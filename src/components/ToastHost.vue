<script setup lang="ts">
import { useTsugumiStore } from '~/stores/tsugumiStore'

const store = useTsugumiStore()
</script>

<template>
  <div class="tsu-toast-stack" aria-live="polite">
    <TransitionGroup name="toast-pop">
      <div
        v-for="t in store.toasts"
        :key="t.id"
        class="tsu-toast"
        :data-kind="t.kind"
      >
        {{ t.text }}
      </div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.tsu-toast-stack {
  position: fixed;
  left: 50%;
  bottom: 26px;
  transform: translateX(-50%);
  z-index: 180;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  pointer-events: none;
}

.tsu-toast {
  padding: 9px 18px;
  border-radius: var(--radius-pill);
  background: rgba(24, 28, 24, 0.9);
  backdrop-filter: blur(12px);
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 550;
  box-shadow: 0 12px 28px -6px rgba(0, 0, 0, 0.3);
}

.tsu-toast[data-kind="error"] {
  background: hsl(356, 68%, 48%);
}

.toast-pop-enter-active,
.toast-pop-leave-active {
  transition: opacity 0.22s var(--ease-out), transform 0.22s var(--ease-out);
}

.toast-pop-enter-from,
.toast-pop-leave-to {
  opacity: 0;
  transform: translateY(10px) scale(0.96);
}
</style>
