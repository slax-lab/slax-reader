<template>
  <div class="search-field">
    <label>
      <svg class="search-icon" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <circle cx="11" cy="11" r="8" />
        <path d="M21 21l-4.35-4.35" />
      </svg>
      <input
        v-ime-guard
        ref="input"
        v-model="text"
        class="search-input"
        :type="type"
        enterkeyhint="search"
        autocomplete="off"
        :aria-label="label"
        :placeholder="placeholder"
        @focus="emit('focus')"
        @keydown.enter.prevent="emit('submit')"
      />
    </label>
    <button v-if="text" class="search-clear" type="button" :aria-label="clearLabel" @mousedown.prevent @click="clear">
      <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M18 6L6 18M6 6l12 12" />
      </svg>
    </button>
  </div>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
  label: string
  placeholder: string
  clearLabel: string
  type?: 'text' | 'search'
}>(), { type: 'search' })

const text = defineModel<string>({ required: true })
const emit = defineEmits<{ focus: [], submit: [], clear: [] }>()
const input = ref<HTMLInputElement>()
const focus = () => input.value?.focus()

function clear() {
  text.value = ''
  emit('clear')
  focus()
}

defineExpose({ focus })
</script>

<style lang="scss" scoped>
.search-field {
  display: flex;
  align-items: center;
  width: 280px;
  min-width: 0;
  height: 33px;
  box-sizing: border-box;
  border: 1px solid var(--slax-border);
  border-radius: var(--slax-radius-sm);
  background: var(--slax-surface);
  -webkit-backdrop-filter: blur(12px);
  backdrop-filter: blur(12px);
  transition: border-color var(--slax-dur-normal) ease;

  label {
    display: flex;
    flex: 1;
    min-width: 0;
    height: 100%;
    align-items: center;
    gap: 8px;
    padding-inline: 14px;
    cursor: text;
  }

  @media (hover: hover) {
    &:hover {
      border-color: color-mix(in srgb, var(--slax-accent) 30%, var(--slax-border));
    }
  }

  &:focus-within {
    border-color: var(--slax-accent);

    @media (forced-colors: active) {
      border-color: Highlight;
    }
  }
}

.search-icon {
  flex: none;
  color: var(--slax-text-light);
}

.search-input {
  flex: 1;
  min-width: 0;
  height: 100%;
  padding: 0;
  border: none;
  background: transparent;
  outline: none;
  font: inherit;
  font-size: var(--slax-fs-meta);
  color: var(--slax-text);

  &::-webkit-search-cancel-button {
    -webkit-appearance: none;
  }

  &::placeholder {
    color: var(--slax-text-light);
    font-weight: 400;
  }
}

.search-clear {
  display: grid;
  place-items: center;
  flex: none;
  width: 28px;
  height: 28px;
  margin-inline-end: 8px;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--slax-text-light);
  cursor: pointer;
  border-radius: 50%;
  transition: color var(--slax-dur-fast), background-color var(--slax-dur-fast);

  @media (hover: hover) {
    &:hover {
      background: var(--slax-accent-bg);
      color: var(--slax-text);
    }
  }

  &:focus-visible {
    outline: none;
    background: var(--slax-accent-bg);
    color: var(--slax-accent);

    @media (forced-colors: active) {
      background: Highlight;
      color: HighlightText;
      forced-color-adjust: none;
    }
  }

  &:active {
    background: var(--slax-border-strong);
  }
}

@media (max-width: 860px) {
  .search-field {
    height: 36px;
    background: var(--slax-surface-solid);

    &:not(:focus-within, :hover) {
      border-color: var(--slax-border-strong);
    }

    label {
      padding-inline: 10px;
    }
  }

  .search-input {
    font-size: var(--slax-fs-body);
    caret-color: var(--slax-accent);
  }

  .search-input::placeholder,
  .search-icon,
  .search-clear {
    color: var(--slax-text-muted);
  }

  .search-clear {
    width: 32px;
    height: 32px;
    margin-inline-end: 4px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .search-field,
  .search-clear {
    transition: none;
  }
}
</style>
