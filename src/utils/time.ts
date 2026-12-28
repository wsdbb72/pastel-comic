/**
 * 兼容时间戳、ISO 字符串及 zh-CN toLocaleString() 输出（含 上午/下午 与斜杠）的安全时间解析，
 * 避免 Safari / iOS WKWebView 对 "YYYY-MM-DD HH:mm:ss" 或中文时段返回 Invalid Date。
 */
export function parseFlexibleTime(raw: unknown): number {
  if (raw === null || raw === undefined || raw === '') return 0
  if (raw instanceof Date) {
    const t = raw.getTime()
    return Number.isFinite(t) ? t : 0
  }
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0) return 0
    return raw < 1e12 ? raw * 1000 : raw
  }
  const text = String(raw).trim()
  if (!text) return 0
  if (/^\d+$/.test(text)) {
    const n = Number(text)
    if (!Number.isFinite(n) || n <= 0) return 0
    return n < 1e12 ? n * 1000 : n
  }

  // 解析 "2026/12/26 下午7:30:00"、"2026-12-26 19:30:00" 等常见本地化格式
  const cnMatch = text.match(
    /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})(?:[,\sT]+(上午|下午|凌晨|中午|晚上)?\s*(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?(?:\s*(AM|PM))?)?$/i
  )
  if (cnMatch) {
    const year = Number(cnMatch[1])
    const month = Number(cnMatch[2])
    const day = Number(cnMatch[3])
    let hour = cnMatch[5] !== undefined ? Number(cnMatch[5]) : 0
    const minute = cnMatch[6] !== undefined ? Number(cnMatch[6]) : 0
    const second = cnMatch[7] !== undefined ? Number(cnMatch[7]) : 0
    const cnPeriod = cnMatch[4] || ''
    const enPeriod = (cnMatch[8] || '').toUpperCase()
    if ((cnPeriod === '下午' || cnPeriod === '晚上' || enPeriod === 'PM') && hour < 12) {
      hour += 12
    } else if ((cnPeriod === '上午' || cnPeriod === '凌晨' || enPeriod === 'AM') && hour === 12) {
      hour = 0
    } else if (cnPeriod === '中午' && hour < 11) {
      hour += 12
    }
    const localTime = new Date(year, month - 1, day, hour, minute, second).getTime()
    if (Number.isFinite(localTime)) return localTime
  }

  const direct = new Date(text).getTime()
  if (Number.isFinite(direct)) return direct
  const isoLike = new Date(text.replace(/\//g, '-').replace(' ', 'T')).getTime()
  return Number.isFinite(isoLike) ? isoLike : 0
}
