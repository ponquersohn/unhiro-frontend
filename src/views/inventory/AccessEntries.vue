<template>
  <article class="card p-4 space-y-2" v-for="entry in entries" :key="entry.uid + entry.principal">
    <h3>{{ entry.name || entry.principal }} · {{ entry.resource }}</h3>
    <div v-for="a in entry.assignments" :key="a.id">
      {{ a.role || a.roleDefinitionId }} · {{ a.path.length > 1 ? 'Group' : 'Direct' }} ·
      {{ a.inherited ? 'Inherited' : 'At scope' }}
    </div>
    <div class="flex gap-2 flex-wrap">
      <span
        v-for="f in entry.facts"
        :key="f.operation"
        :class="f.status === 'Granted' ? 'text-teal-300' : 'text-amber-300'"
        >{{ label(f.capability) }} · {{ f.status }}</span
      >
    </div>
    <details>
      <summary>Explain access</summary>
      <div v-for="fact in entry.facts" :key="fact.operation" class="py-2">
        <strong>{{ fact.operation }} · {{ fact.status }}</strong>
        <p v-for="grant in fact.grants" :key="grant.assignment || grant.policy">
          {{ grant.membership_names.join(' → ') }} → {{ grant.role || 'Legacy access policy' }} →
          {{ grant.scope || entry.resource }}
          <span v-if="grant.condition">· Conditional</span>
        </p>
      </div>
      <pre>{{ JSON.stringify(entry, null, 2) }}</pre>
    </details>
  </article>
</template>
<script setup lang="ts">
defineProps<{ entries: any[] }>()
const label = (s: string) => s.replace(/[-_]/g, ' ')
</script>
<style scoped>
pre {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  max-height: 28rem;
  overflow: auto;
}
</style>
