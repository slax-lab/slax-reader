<template>
  <div class="privacy">
    <main :lang="documentLocale">
      <div class="privacy-wrapper app-document-content">
        <ContentRenderer v-if="page" :value="page" />
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
definePageMeta({
  alias: ['/en/privacy', '/zh/privacy', '/en/privacy/app-light', '/en/privacy/app-dark', '/zh/privacy/app-light', '/zh/privacy/app-dark'],
  middleware: 'app-document-appearance'
})
const { page, documentLocale } = await useAgreementDocument('privacy')
</script>

<style lang="scss" scoped>
@use '~~/styles/markdown/content.scss' as markdownContent;

.privacy {
  main {
    --style: py-40px px-20px flex-center;
    background: var(--slax-bg);

    .privacy-wrapper {
      --style: max-w-800px;
      @include markdownContent.contentStyle;
    }
  }
}
</style>
