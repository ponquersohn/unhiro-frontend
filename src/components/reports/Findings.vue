<script setup lang="ts">
defineProps<{ items: string[] }>()
</script>
<template>
  <article>
    <h2 class="text-lg font-semibold">Key findings</h2>
    <ul class="mt-3 space-y-3 pl-4 list-disc marker:text-indigo-400 text-slate-400 print:text-slate-800">
      <li v-for="item in items" :key="item">{{ item }}</li>
    </ul>
  </article>
</template>
