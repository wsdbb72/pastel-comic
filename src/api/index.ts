import Axios, {AxiosError, type AxiosRequestTransformer, type AxiosResponse, type InternalAxiosRequestConfig} from 'axios';
import {Cookies} from '@/utils';
import router from '@/router';
import {getSessionBlobSignal, sessionStore} from '@/store/session';
import Response from '@/type/response';

// 接口路径的设置
const url = import.meta.env.DEV ? import.meta.env.VITE_APP_PROXY_HTTP_URL : import.meta.env.VITE_APP_PATH;
let lastTokenErrorAt = 0;

function isApiRequest({baseURL, url: path}: InternalAxiosRequestConfig) {
  try {
    // 用 Axios 的拼接规则处理相对路径和 //host，再按浏览器实际使用的协议、主机、端口比对。
    const target = new URL(Axios.getUri({baseURL, url: path}), document.baseURI);
    return target.origin === new URL(url || '/', window.location.href).origin;
  } catch {
    return false;
  }
}

export const setApiToken: AxiosRequestTransformer = function (data, headers) {
  const token = isApiRequest(this) && Cookies.getToken();
  if (!token) {
    headers.delete('token');
    return data;
  }
  headers.set('token', token);
  // 封面等二进制内容仅在本次会话内有效，保留组件本身的取消信号。
  if (this.responseType === 'blob') {
    const sessionSignal = getSessionBlobSignal();
    if (!this.signal) this.signal = sessionSignal;
    else if (this.signal instanceof AbortSignal && AbortSignal.any) {
      this.signal = AbortSignal.any([this.signal, sessionSignal]);
    }
  }
  return data;
};

function handleTokenError(config: InternalAxiosRequestConfig) {
  // 外部分享链接和上个账号迟到的错误都不能清掉当前登录态。
  if (!isApiRequest(config) || (config.headers.get('token') || '') !== Cookies.getToken()) return;
  sessionStore.logout();
  if (router.currentRoute.value?.name !== 't-login') {
    router.replace({name: 't-login'});
  }
}

/**
 * 创建默认接口请求设置
 * 传参接收使用json
 * 默认传参 userid 时间戳 密钥
 * @type {Axios}
 */
const ajax = Axios.create({
  baseURL: url,
  timeout: 10 * 1000,
  params: {},
  headers: {
    'Content-Type': 'application/json; charset=UTF-8',
  },
  transformRequest: [
    setApiToken,
    (data, headers) => {
      // 判断是否为FormData或不需要JSON转换的情况
      const contentType = headers['Content-Type'] || headers['content-type'];
      const isFormData = data instanceof FormData;
      const isJsonType = contentType && contentType.includes('json');

      // 只有在不是FormData且是JSON类型的情况下才进行数据处理和JSON转换
      if (!isFormData && isJsonType) {
        // 获取时间戳
        const timestamp = new Date().getTime();
        // 初始化传参
        data = data || {};
        // 加入时间戳与密钥
        data = Object.assign(data, {
          timestamp,
        });

        // 删除多余参数
        if (data.data && data.data.createTime) {
          delete data.data.createTime;
        }
        if (data.data && data.data.updateTime) {
          delete data.data.updateTime;
        }

        // 返回json
        return JSON.stringify(data);
      } else {
        // 对于FormData或非JSON类型，直接返回原始数据
        return data;
      }
    },
  ],
  transformResponse: [
    function (response: Response) {
      // Blob.text() 是异步的，交给响应拦截器处理。
      if (response instanceof Blob) return response;
      // 修复类型错误，确保response符合Response类型
      response = response || {code: 200, message: '', data: null};

      if (typeof response === 'string') {
        const raw = (response as string).trim();
        if (!raw) {
          response = {code: 200, message: '', data: null};
        } else {
          try {
            response = JSON.parse(raw);
          } catch {
            // 反代 502/504/413 等非 JSON HTML 响应优雅降级，避免 transformResponse 抛 SyntaxError
            response = {code: 500, message: '', data: null, status: 'non-json'} as any;
          }
        }
      }

      const isTokenError = response.status === 'token error';
      const now = Date.now();
      const suppressTokenSpam = isTokenError && now - lastTokenErrorAt < 2500;
      if (isTokenError && !suppressTokenSpam) {
        lastTokenErrorAt = now;
      }

      if (response.message && !(response.status === 'failed' && response.availability) && !suppressTokenSpam) {
        let type: string;
        const code = Number(response.code);
        if (code >= 200 && code < 300) type = 'success';
        else if (code >= 500) type = 'error';
        else if (code >= 400) type = 'warning';
        else {
          switch (response.code) {
            case 0:
              type = 'success';
              break;
            case 1:
              type = 'error';
              break;
            case 2:
              type = 'warning';
              break;
            default:
              type = 'info';
              break;
          }
        }

        ElMessage({
          // eslint-disable-next-line @typescript-eslint/ban-ts-comment
          // @ts-ignore
          message: response.message,
          type: type,
        });
      }

      // 初次部署
      if (response.status === 'first deploy' && isApiRequest(this)) {
        router.push('/init');
      }

      // 消息可以去重，失效凭证必须每次清理。
      if (isTokenError) handleTokenError(this);

      // 处理时间格式 —— 兼容:ISO字符串、Date对象、数字/字符串形式的毫秒或秒级时间戳
      // 无效时间不要覆盖成 "Invalid Date" 字符串
      const toValidDate = (v: any): Date | null => {
        if (v === null || v === undefined || v === '') return null;
        if (v instanceof Date) return isNaN(v.getTime()) ? null : v;
        // 数字或纯数字字符串 => 时间戳
        if (typeof v === 'number' || (typeof v === 'string' && /^\d+$/.test(v))) {
          let n = Number(v);
          if (!isFinite(n)) return null;
          // 10位视为秒级时间戳,转成毫秒
          if (String(Math.trunc(n)).length <= 10) n = n * 1000;
          const d = new Date(n);
          return isNaN(d.getTime()) ? null : d;
        }
        if (typeof v !== 'string') return null;
        const d = new Date(v);
        return isNaN(d.getTime()) ? null : d;
      };

      // 命名匹配:createTime / updateTime / readTime / lastTime / xxxTime / xxxAt
      const TIME_KEY_RE = /^(?:.*T|t)ime$|^(?:.*A|a)t$|^(?:create|update|read|last|start|end|finish)Time$/;
      // 递归规范化对象中的时间字段;限制深度避免环形引用/巨大对象性能问题
      const normalizeTimes = (node: any, depth = 0): void => {
        if (!node || depth > 6) return;
        if (Array.isArray(node)) {
          for (const it of node) normalizeTimes(it, depth + 1);
          return;
        }
        if (typeof node !== 'object') return;
        for (const key of Object.keys(node)) {
          const val = node[key];
          if (val && typeof val === 'object') {
            normalizeTimes(val, depth + 1);
            continue;
          }
          if (key !== 'expiresAt' && TIME_KEY_RE.test(key) && val !== null && val !== undefined && val !== '') {
            const d = toValidDate(val);
            node[key] = d ? d.toLocaleString() : '';
          }
        }
      };

      if (response.list) normalizeTimes(response.list);
      if (response.data) normalizeTimes(response.data);

      return response;
    },
  ],
});

// 下载接口即使返回 HTTP 200 也可能携带 JSON 业务错误。只读取 JSON 或小型错误体，避免展开整本漫画。
async function decodeBlobError(response: AxiosResponse) {
  const blob = response.data;
  if (!(blob instanceof Blob)) return false;
  const isJson = /[/+]json\b/i.test(blob.type || String(response.headers['content-type'] || ''));
  if (!isJson && (blob.size > 64 * 1024 || !/^\s*\{/.test(await blob.slice(0, 64).text()))) return false;

  try {
    response.data = JSON.parse(await blob.text());
  } catch {
    if (!isJson) return false;
    response.data = {message: '下载失败，服务器返回了无效的 JSON'};
  }
  if (response.data?.status === 'token error') handleTokenError(response.config);
  return true;
}

ajax.interceptors.response.use(
  async (response) => {
    if (await decodeBlobError(response)) {
      throw new AxiosError(response.data?.message || '下载失败', AxiosError.ERR_BAD_RESPONSE,
        response.config, response.request, response);
    }
    return response;
  },
  async (error) => {
    if (error.response) await decodeBlobError(error.response);
    throw error;
  },
);

/**
 * 将加载到的list进行排序
 * @param arr
 */
function array_sort(arr: any[]) {
  arr.sort((a: any, b: any) => {
    const valueA: any = a.match(/\d+(?=\b)/);
    const valueB: any = b.match(/\d+(?=\b)/);

    return valueA - valueB;
  });
}

/**
 * 将加载到的list进行排序
 * @param arr
 */
function array_sort_name(arr: any[]) {
  arr.sort((a: any, b: any) => {
    const valueA: any = a.name.match(/\d+(?=\b)/);
    const valueB: any = b.name.match(/\d+(?=\b)/);

    return valueA - valueB;
  });
}

export {ajax, url, array_sort, array_sort_name};
