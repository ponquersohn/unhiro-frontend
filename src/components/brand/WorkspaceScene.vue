<script setup lang="ts">
import UnhiroLogo from './UnhiroLogo.vue'

defineProps<{
  artwork: string
  status?: string
  title?: string
  accent?: string
  description?: string
}>()
</script>

<template>
  <main class="scene" :class="{ 'sign-in': !status }">
    <div class="frame">
      <UnhiroLogo class="text-2xl sm:text-[1.7rem]" />
      <div class="stage">
        <div class="content">
          <template v-if="status">
            <p class="status">{{ status }}</p>
            <h1>{{ title }}<span>{{ accent }}</span></h1>
            <p role="alert" class="description">{{ description }}</p>
          </template>
          <slot />
        </div>
        <img :src="artwork" alt="" class="mascot" />
      </div>
    </div>
  </main>
</template>

<style scoped>
.scene {
  background:
    linear-gradient(0deg, #040b1e, transparent 22%),
    linear-gradient(90deg, #03091de6 10%, #050e2cad 44%, transparent 76%),
    url('@/assets/illustrations/cloudscape.webp') 56% center / cover;
  background-color: #060b19;
  color: #f7f9ff;
}
.frame {
  width: min(86%, 1170px);
  margin-inline: auto;
  min-height: 100vh;
  min-height: 100svh;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  padding-block: clamp(24px, 5vh, 56px);
}
.stage {
  flex: 1;
  width: 100%;
  display: grid;
  grid-template-columns: 1fr 1fr;
  align-items: center;
  gap: 5%;
  padding: 48px 0 80px;
}
.mascot {
  width: 100%;
  max-height: 65vh;
  object-fit: contain;
  filter: drop-shadow(0 18px 30px #15247440);
}
.status {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 6px 14px;
  font-size: .85rem;
  font-weight: 500;
  color: #d3e2ff;
  background: #35569430;
  border: 1px solid #799ce658;
  border-radius: 999px;
}
.status::before {
  content: '';
  border-radius: 50%;
  background: #ffbf78;
  width: 7px;
  height: 7px;
  box-shadow: 0 0 10px #ffae5699;
}
h1 {
  margin: 24px 0 20px;
  font-size: clamp(2.4rem, 4.65vw, 4.2rem);
  font-weight: 700;
  letter-spacing: -.06em;
  line-height: 1.08;
}
h1 span {
  display: block;
  width: fit-content;
  background: linear-gradient(98deg, #78c8ff, #99a6ff, #dbadff);
  background-clip: text;
  color: transparent;
}
.description {
  max-width: 27rem;
  margin-bottom: 30px;
  font-size: clamp(1rem, 1.4vw, 1.16rem);
  line-height: 1.6;
  color: #d2def2;
  text-wrap: pretty;
}
.scene :deep(.scene-action) {
  @apply inline-flex min-h-12 items-center justify-center gap-2.5 rounded-xl border border-blue-300/40 px-5 text-sm font-semibold text-white;
  background: linear-gradient(110deg, #2364e1, #5749e7);
  box-shadow: 0 6px 24px #244eff38, inset 0 1px #ffffff20;
}
.scene :deep(.scene-action:hover) { filter: brightness(1.12) }
@media (max-width: 760px) {
  .scene {
    background:
      linear-gradient(0deg, #060b19, transparent 25%, #03091ded 57%, #03091c 73%),
      url('@/assets/illustrations/cloudscape.webp') 72% bottom / auto 64% no-repeat;
  }
  .frame { width: min(88%, 450px) }
  .stage {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 28px;
    padding: 40px 0 0;
  }
  .content { width: 100% }
  .mascot { width: min(68%, 29svh); max-height: none }
  h1 { margin-block: 18px 14px; font-size: clamp(2rem, 9.5vw, 3rem) }
  .description { margin-bottom: 22px }
  .sign-in .stage { gap: 16px; padding-top: 28px }
  .sign-in .mascot { width: min(74%, 27svh); transform: translateX(14%) }
  .sign-in {
    background-image:
      linear-gradient(0deg, #060b19, transparent 17%, #03091cbd 34%, #03091c 60%),
      url('@/assets/illustrations/cloudscape.webp');
  }
}
@media (prefers-reduced-motion: no-preference) {
  .mascot { animation: arrive .65s ease-out }
  @keyframes arrive {
    from { translate: 0 16px; opacity: 0 }
    to { translate: 0; opacity: 1 }
  }
}
@media (forced-colors: active) {
  h1 span { color: CanvasText }
}
</style>
