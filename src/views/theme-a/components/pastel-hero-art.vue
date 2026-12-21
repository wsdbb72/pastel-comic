<template>
  <!-- 高质量 Pastel Comic 横向插画；传入 image 时可直接替换为自定义图片 -->
  <div class="pastel-hero-art" :class="`pastel-hero-art--${variant}`">
    <img v-if="image" :src="image" class="pastel-hero-art__image" alt="" draggable="false" />
    <svg v-else viewBox="0 0 1200 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient :id="`sky-${uid}`" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" :stop-color="palette.sky1" />
          <stop offset="52%" :stop-color="palette.sky2" />
          <stop offset="100%" :stop-color="palette.sky3" />
        </linearGradient>
        <linearGradient :id="`hair-${uid}`" x1="0" y1="0" x2="0.8" y2="1">
          <stop offset="0%" :stop-color="palette.hair1" />
          <stop offset="100%" :stop-color="palette.hair2" />
        </linearGradient>
        <linearGradient :id="`cloth-${uid}`" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#ffffff" />
          <stop offset="100%" :stop-color="palette.cloth" />
        </linearGradient>
        <linearGradient :id="`ribbon-${uid}`" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" :stop-color="palette.ribbon1" />
          <stop offset="100%" :stop-color="palette.ribbon2" />
        </linearGradient>
        <radialGradient :id="`glow-${uid}`" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#ffffff" stop-opacity=".72" />
          <stop offset="100%" stop-color="#ffffff" stop-opacity="0" />
        </radialGradient>
      </defs>

      <rect width="1200" height="360" :fill="`url(#sky-${uid})`" />
      <circle cx="905" cy="118" r="138" :fill="`url(#glow-${uid})`" />
      <circle cx="972" cy="72" r="34" fill="#FFF5FA" opacity=".78" />

      <!-- 柔和云层 -->
      <g fill="#ffffff" opacity=".66">
        <ellipse cx="160" cy="70" rx="92" ry="22" />
        <ellipse cx="228" cy="58" rx="62" ry="18" />
        <ellipse cx="560" cy="54" rx="78" ry="18" />
        <ellipse cx="622" cy="46" rx="46" ry="14" />
        <ellipse cx="1080" cy="120" rx="86" ry="20" opacity=".55" />
      </g>

      <!-- 远景日式校园 / 鸟居剪影 -->
      <g :fill="palette.building" opacity=".28">
        <path d="M40 286h420v12H40z" />
        <path d="M84 212l64-38 64 38v74H84z" />
        <path d="M212 196h128v90H212z" />
        <path d="M184 200l92-48 92 48h-22l-70-34-70 36z" />
        <path d="M236 222h22v24h-22zM270 222h22v24h-22zM304 222h22v24h-22z" fill="#ffffff" opacity=".55" />
        <path d="M354 212l45-28 45 28v74h-90z" />
        <path d="M392 224h14v26h-14z" fill="#ffffff" opacity=".5" />
        <path d="M120 250h20v36h-20zM90 246l40-24 40 24" />
        <path d="M36 152h84v8H36zM47 160h10v54H47zM99 160h10v54H99zM56 144c18-10 26-10 44 0" />
      </g>

      <!-- 樱花树 -->
      <g :fill="palette.tree" opacity=".72">
        <path d="M1080 328c-12-52-20-96-36-142 16-4 24-16 32-34 8 22 18 34 34 44 4 12 2 22-4 32 6 34 14 66 22 100z" opacity=".5" />
        <circle cx="1012" cy="146" r="34" />
        <circle cx="1068" cy="112" r="42" />
        <circle cx="1126" cy="142" r="36" />
        <circle cx="1160" cy="98" r="30" />
        <circle cx="980" cy="110" r="26" opacity=".75" />
        <circle cx="1036" cy="76" r="28" opacity=".7" />
      </g>
      <g :fill="palette.petal">
        <circle cx="1002" cy="132" r="6" opacity=".8" />
        <circle cx="1064" cy="96" r="5" opacity=".75" />
        <circle cx="1124" cy="128" r="6" opacity=".8" />
        <circle cx="1142" cy="88" r="4" opacity=".7" />
        <circle cx="984" cy="96" r="4" opacity=".7" />
        <path d="M760 86c8-10 20-8 22 4-8 4-16 3-22-4z" opacity=".72" />
        <path d="M1148 206c10-12 24-10 26 5-10 5-19 4-26-5z" opacity=".72" />
        <path d="M668 150c7-9 18-7 20 4-7 4-14 2-20-4z" opacity=".55" />
        <path d="M936 258c8-10 20-8 22 4-8 4-16 3-22-4z" opacity=".62" />
      </g>

      <!-- 前景地面与花丛 -->
      <path d="M0 318c178-30 340-24 540 4 216 30 414 18 660-12v50H0z" :fill="palette.ground" opacity=".75" />
      <g :fill="palette.petal" opacity=".7">
        <circle cx="648" cy="334" r="10" />
        <circle cx="672" cy="326" r="7" />
        <circle cx="704" cy="338" r="8" />
        <circle cx="736" cy="330" r="6" />
        <circle cx="1078" cy="332" r="9" />
        <circle cx="1112" cy="324" r="6" />
        <circle cx="1154" cy="338" r="8" />
      </g>

      <!-- 二次元人物主体（居右） -->
      <g transform="translate(806 46)">
        <!-- 长发后层 -->
        <path d="M92 74c-42 8-62 46-60 102 2 58-14 98-26 132h72c-12-46-8-82 4-118 6-20 10-40 10-60z" :fill="`url(#hair-${uid})`" />
        <path d="M166 82c34 18 44 62 34 112-8 44 0 80 16 114h-72c12-40 4-76-4-108-8-34-4-74 26-118z" :fill="`url(#hair-${uid})`" />
        <!-- 脖子与上衣 -->
        <path d="M112 204h34l6 28h-46z" fill="#FFE2D8" />
        <path d="M74 232c26-14 82-18 118 0l28 128H48z" :fill="`url(#cloth-${uid})`" />
        <!-- 水手领 -->
        <path d="M84 234l44 28 44-28 16 22-44 32-22-16-22 16-44-32z" :fill="palette.collar" opacity=".92" />
        <path d="M128 260l18 14-18 26-18-26z" :fill="`url(#ribbon-${uid})`" />
        <!-- 手臂 -->
        <path d="M70 246c-18 12-28 34-28 62l18 8c2-24 10-40 24-52z" fill="#FFE6DE" />
        <!-- 头部 -->
        <ellipse cx="128" cy="154" rx="48" ry="52" fill="#FFE8E0" />
        <!-- 刘海 -->
        <path d="M78 148c4-40 30-64 62-62 32 4 44 28 42 62-14-20-26-26-36-26-6 12-18 18-32 20-14-2-26-6-36-14z" :fill="`url(#hair-${uid})`" />
        <path d="M86 136c-2 26 0 54 8 78l12-2c-8-22-8-46-4-68z" :fill="`url(#hair-${uid})`" />
        <path d="M168 136c4 28 2 56-6 82l-12-4c8-22 8-48 4-70z" :fill="`url(#hair-${uid})`" />
        <!-- 发饰 -->
        <g transform="translate(156 92) rotate(18)">
          <path d="M0 0l18-8-4 18z" :fill="palette.ribbon1" />
          <path d="M0 0l16 12-18 2z" :fill="palette.ribbon2" />
          <circle cx="2" cy="2" r="4" fill="#FFF5FA" />
        </g>
        <!-- 眼睛 -->
        <ellipse cx="108" cy="156" rx="9" ry="12" fill="#333959" />
        <ellipse cx="148" cy="156" rx="9" ry="12" fill="#333959" />
        <circle cx="111" cy="152" r="3.2" fill="#ffffff" />
        <circle cx="151" cy="152" r="3.2" fill="#ffffff" />
        <path d="M97 141c7-4 15-4 21 0M138 141c7-4 15-4 21 0" stroke="#5B5F82" stroke-width="2.4" stroke-linecap="round" fill="none" />
        <!-- 腮红与嘴 -->
        <ellipse cx="96" cy="176" rx="8" ry="4" fill="#F7A9BE" opacity=".55" />
        <ellipse cx="164" cy="176" rx="8" ry="4" fill="#F7A9BE" opacity=".55" />
        <path d="M120 178c4 4 10 4 14 0" stroke="#C8788D" stroke-width="2" stroke-linecap="round" fill="none" />
        <!-- 飘动发梢 -->
        <path d="M60 286c-18 8-30 22-38 38M198 282c16 10 26 24 32 42" :stroke="palette.hair2" stroke-width="5" stroke-linecap="round" fill="none" opacity=".55" />
      </g>
    </svg>
  </div>
</template>

<script lang="ts" setup>
import { computed } from 'vue'

const props = withDefaults(defineProps<{ variant?: 'sakura' | 'campus' | 'starry'; image?: string }>(), {
  variant: 'sakura',
})

let seed = 0
const uid = `hero-${++seed}`

const palettes = {
  sakura: {
    sky1: '#CFE0FF', sky2: '#E7D8FF', sky3: '#FFE4F1',
    hair1: '#C7B4FF', hair2: '#F4A9CC', cloth: '#D9E5FF', collar: '#6689F5',
    ribbon1: '#F28BB8', ribbon2: '#A78BFA', building: '#7384C9',
    tree: '#F3A9C6', petal: '#F7B5D0', ground: '#E5D8FA',
  },
  campus: {
    sky1: '#CBE6FF', sky2: '#D9E7FF', sky3: '#FFE9D8',
    hair1: '#8FB3FF', hair2: '#B8A4FF', cloth: '#E6F0FF', collar: '#5276E8',
    ribbon1: '#F28BB8', ribbon2: '#F7B267', building: '#6377B8',
    tree: '#F6C0D5', petal: '#FFD1C2', ground: '#DDE4FB',
  },
  starry: {
    sky1: '#C9D2FF', sky2: '#DDD3FF', sky3: '#F2E4FF',
    hair1: '#A99BFF', hair2: '#F29DCB', cloth: '#E4E8FF', collar: '#6689F5',
    ribbon1: '#F28BB8', ribbon2: '#7D9BFF', building: '#6C70C4',
    tree: '#EBAED4', petal: '#F9C9E3', ground: '#DDD9FA',
  },
} as const

const palette = computed(() => palettes[props.variant] || palettes.sakura)
</script>

<style scoped>
.pastel-hero-art {
  position: absolute;
  inset: 0;
  overflow: hidden;
}
.pastel-hero-art svg,
.pastel-hero-art__image {
  width: 100%;
  height: 100%;
  display: block;
  object-fit: cover;
}
</style>
