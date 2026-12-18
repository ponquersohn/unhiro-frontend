<template>
  <EntityLink v-if="reference" :entity="reference" />
  <span v-else-if="pathNodes" class="inline-flex flex-wrap items-center gap-2"><template v-for="(node,i) in pathNodes" :key="i"><span v-if="i" class="text-slate-600">→</span><EntityValue :value="node" /></template></span>
  <span v-else-if="relationship" class="inline-flex items-center gap-2"><EntityValue :value="relationship.source" /><span class="text-slate-500">{{ relationship.type }}</span><EntityValue :value="relationship.target" /></span>
  <span v-else-if="Array.isArray(value)" class="inline-flex flex-wrap gap-x-3 gap-y-1"><EntityValue v-for="(item,i) in value.slice(0,20)" :key="i" :value="item" /><span v-if="value.length > 20" class="text-slate-500">… {{ value.length - 20 }} more</span></span>
  <span v-else>{{ formatted }}</span>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import EntityLink from './EntityLink.vue'
import { entityFromGraph, type EntityRef } from '@/lib/entities'
const props=defineProps<{value:unknown;column?:string}>()
const reference=computed<EntityRef|null>(()=>{
  const p=props.value as Record<string,any>
  if(p&&typeof p==='object'&&!Array.isArray(p)){
    const labels=p._labels || (p.permission_id?['EntraIDAppRole']:p.key_id?['EntraIDClientSecret']:p.application_object_id?['EntraIDAppRegistration']:p.object_id&&p.app_id?['EntraIDServicePrincipal']:p.object_id&&p.user_principal_name?['EntraIDUser']:p.object_id&&p.security_enabled!=null?['EntraIDGroup']:p.id&&p.kind?['Persona']:[])
    const ref=entityFromGraph(labels,p,p._element_id)
    if(ref)return ref
    if(p._element_id)return {kind:'objects',id:p._element_id,name:p.display_name || p._element_id}
  }
  if(typeof props.value==='string'&&props.column){const col=props.column.toLowerCase();const kind=col==='app_id'||col.endsWith('.app_id')?'apps':col.endsWith('permission_id')?'permissions':col.endsWith('key_id')?'credentials':null;if(kind)return {kind,id:props.value,name:props.value}}
  return null
})
const pathNodes=computed(()=>{const v=props.value as any;return v?._path && Array.isArray(v.nodes)?v.nodes:null})
const relationship=computed(()=>{const v=props.value as any;return v?._relationship?v:null})
const formatted=computed(()=>props.value==null?'—':typeof props.value==='object'?JSON.stringify(props.value):String(props.value))
</script>
