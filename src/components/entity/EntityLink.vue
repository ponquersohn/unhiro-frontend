<template>
  <RouterLink :to="entityHref(entity.kind, entity.id, entity.platform_id)"
    class="entity-link inline-flex items-center gap-1.5 min-w-0 max-w-full align-bottom text-brand-400 hover:text-brand-50 rounded-sm transition-colors"
    :title="`Open ${entity.type_label || entityKinds[entity.kind]?.label || 'object'} details`" @click.stop>
    <component v-if="icon" :is="entityKinds[entity.kind]?.icon" class="w-3.5 h-3.5 shrink-0 opacity-70" />
    <span class="truncate" :title="entity.name || entity.id"><slot>{{ entity.name || entity.id }}</slot></span>
  </RouterLink>
</template>
<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { entityHref, entityKinds, type EntityRef } from '@/lib/entities'
defineProps<{ entity: EntityRef; icon?: boolean }>()
</script>
