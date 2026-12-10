<script setup lang="ts">
import { useTemplateRef } from 'vue'

import { useElementSize } from '@vueuse/core'

const projectionWidth = 376
const projectionHeight = 148
const { width, height } = useElementSize(useTemplateRef<HTMLElement>('clip'))
</script>

<template>
  <span ref="clip" class="beam-clip" aria-hidden="true">
    <span
      class="beam-projection"
      :style="{
        width: `${projectionWidth}px`,
        height: `${projectionHeight}px`,
        transform: `scale(${width / projectionWidth}, ${height / projectionHeight})`
      }"
    >
      <span class="beam-layer beam-refraction" />
      <span class="beam-layer beam-glint" />
      <span class="beam-layer beam-bloom" />
    </span>
  </span>
</template>

<style scoped>
@property --slax-popup-beam-angle {
  syntax: '<angle>';
  inherits: true;
  initial-value: 0deg;
}

.beam-clip {
  position: absolute;
  inset: 0;
  overflow: hidden;
  border-radius: inherit;
  pointer-events: none;
}

/* Draw in the prototype's card proportions so the same angles reach the same edges. */
.beam-projection {
  --beam-sweep: conic-gradient(
    from var(--slax-popup-beam-angle, 0deg),
    transparent 30%, #ffffff1a 36%, #ffffff59 44%, white 52% 80%,
    #ffffff59 86%, #ffffff1a 92%, transparent 95%
  );
  position: absolute;
  inset: 0 auto auto 0;
  overflow: hidden;
  border-radius: 20px;
  transform-origin: top left;
  animation: beam-sweep 1.96s linear infinite;
}

.beam-layer {
  position: absolute;
  inset: 0;
  border-radius: inherit;
}

.beam-refraction,
.beam-glint {
  --beam-lens-depth: 1;
  --beam-lenses:
    radial-gradient(ellipse 64px calc(31px * var(--beam-lens-depth)) at 12% -4%, rgb(67 141 255 / var(--beam-color-alpha, .451)), transparent),
    radial-gradient(ellipse 62px calc(34px * var(--beam-lens-depth)) at 33% -6%, rgb(233 70 134 / var(--beam-color-alpha, .451)), transparent),
    radial-gradient(ellipse 35px calc(62px * var(--beam-lens-depth)) at 2% 68%, rgb(62 207 100 / var(--beam-color-alpha, .451)), transparent),
    radial-gradient(ellipse 83px calc(25px * var(--beam-lens-depth)) at 55% 100%, rgb(56 158 255 / var(--beam-color-alpha, .475)), transparent),
    radial-gradient(ellipse 166px calc(33px * var(--beam-lens-depth)) at 76% 103%, rgb(113 81 255 / var(--beam-color-alpha, .412)), transparent),
    radial-gradient(ellipse 68px calc(32px * var(--beam-lens-depth)) at 94% 0%, rgb(255 137 61 / var(--beam-color-alpha, .451)), transparent),
    radial-gradient(ellipse 42px calc(51px * var(--beam-lens-depth)) at 100% 27%, rgb(214 80 208 / var(--beam-color-alpha, .451)), transparent);
  background: var(--beam-lenses);
  animation: beam-hue 12s ease-in-out infinite;
}

.beam-refraction {
  --beam-lens-depth: 1.7;
  --beam-color-alpha: 0.82;
  box-shadow: inset 0 0 9px 1px #ffffff38;
  mask-image:
    var(--beam-sweep),
    linear-gradient(white, transparent 44px, transparent calc(100% - 44px), white),
    linear-gradient(to right, white, transparent 28px, transparent calc(100% - 28px), white);
  mask-composite: intersect, add;
  opacity: 0.72;
}

.beam-glint {
  padding: 1px;
  background:
    conic-gradient(from var(--slax-popup-beam-angle, 0deg), transparent 54%, #ffffff5c 64%, #ffffffb3 67%, #ffffff40 72%, transparent 79%),
    var(--beam-lenses);
  mask: var(--beam-sweep), linear-gradient(white 0 0) content-box, linear-gradient(white 0 0);
  mask-composite: intersect, exclude;
  opacity: 0.23;
}

.beam-bloom {
  filter: blur(8px);
  opacity: 0.25;
}

.beam-bloom::before {
  content: '';
  position: absolute;
  inset: 0;
  padding: 3px;
  border-radius: inherit;
  background: conic-gradient(from var(--slax-popup-beam-angle, 0deg), transparent 61%, #ffffff33 67%, #ffffffcc 70%, #ffffff40 74%, transparent 82%);
  mask: linear-gradient(white 0 0) content-box, linear-gradient(white 0 0);
  mask-composite: exclude;
}

@keyframes beam-sweep {
  to { --slax-popup-beam-angle: 360deg; }
}

@keyframes beam-hue {
  0%, 100% { filter: hue-rotate(-30deg) brightness(1.3) saturate(1.2); }
  50% { filter: hue-rotate(30deg) brightness(1.3) saturate(1.2); }
}

@media (prefers-reduced-motion: reduce) {
  .beam-projection,
  .beam-refraction,
  .beam-glint {
    animation: none;
  }
}
</style>
