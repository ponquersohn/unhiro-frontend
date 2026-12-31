<script setup lang="ts">
import { ArrowRight } from 'lucide-vue-next'
import WorkspaceScene from '@/components/brand/WorkspaceScene.vue'
import investigate from '@/assets/illustrations/investigate.webp'
</script>

<template>
  <WorkspaceScene
    :artwork="investigate"
    status="404 · Page not found"
    title="We even"
    accent="zoomed in."
    description="We couldn’t find this page. Check the address or head back to your dashboard."
  >
    <RouterLink class="scene-action" to="/dashboard">Go to dashboard <ArrowRight class="size-4" aria-hidden="true" /></RouterLink>
  </WorkspaceScene>
</template>
