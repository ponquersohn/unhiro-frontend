<template>
  <div class="entity-page h-full min-h-0 min-w-0 overflow-y-auto overflow-x-hidden" ref="scrollRoot">
    <div class="max-w-[1500px] mx-auto space-y-5 pb-10 pr-1">
      <div class="flex items-center gap-2 text-xs text-slate-500 pt-1">
        <RouterLink :to="browseHref" class="hover:text-brand-400">{{ config.plural }}</RouterLink>
        <ChevronRight class="w-3 h-3" /><span class="truncate text-slate-400">{{ entity?.name || 'Object details' }}</span>
      </div>
      <div v-if="loading && !detail" class="card p-12 animate-pulse space-y-5" aria-label="Loading entity details">
        <div class="h-8 w-2/3 bg-slate-700/40 rounded" /><div class="h-4 w-1/3 bg-slate-700/30 rounded" /><div class="h-24 bg-slate-800/50 rounded-lg" />
      </div>
      <div v-else-if="error" class="card p-12 text-center space-y-3" role="alert">
        <img :src="notFound ? investigate : disconnected" alt="" class="mx-auto w-32" />
        <h1 class="text-lg font-medium">{{ notFound ? 'Object not found' : 'Could not load this object' }}</h1>
        <p class="text-sm text-slate-400">{{ notFound ? 'It may have been removed, or this consent may no longer be present in the current snapshot.' : 'Check the connection and try again.' }}</p>
        <button class="btn-secondary" @click="load">Try again</button>
      </div>
      <div v-else-if="detail?.choices?.length" class="card p-7 space-y-4">
        <h1 class="text-xl font-semibold">Choose a platform</h1><p class="text-sm text-slate-400">This identifier exists on more than one platform. Open the context you want to inspect.</p>
        <div v-for="choice in detail.choices" :key="choice.element_id || choice.id + String(choice.platform_id)" class="p-4 rounded-lg bg-surface flex justify-between gap-4">
          <EntityLink :entity="choice" icon /><span class="text-sm text-slate-400">{{ [choice.properties?.api_name, choice.properties?.permission_type, choice.properties?.source_platform_name || (choice.platform_id ? `Platform ${choice.platform_id}` : 'Global catalog')].filter(Boolean).join(' · ') }}</span>
        </div>
      </div>
      <template v-else-if="entity && detail">
        <header class="entity-banner rounded-2xl border border-slate-700/60 overflow-hidden">
          <div class="px-6 pt-6 pb-5 sm:px-8 sm:pt-7">
            <div class="flex items-start justify-between gap-4">
              <div class="flex gap-4 min-w-0">
                <div :class="['w-14 h-14 p-3 rounded-2xl bg-slate-900/60 border border-white/10 shrink-0', config.color]"><component :is="config.icon" class="w-7 h-7" /></div>
                <div class="min-w-0">
                  <p class="text-xs uppercase tracking-[0.2em] text-slate-400 mb-1.5">{{ entity.type_label || config.label }}<span v-if="properties.kind"> · {{ properties.kind }}</span></p>
                  <h1 class="text-xl sm:text-2xl font-semibold tracking-tight text-slate-100 break-words">{{ entity.name }}</h1>
                  <p v-if="kind === 'users' && (properties.job_title || properties.department)" class="mt-1 text-sm text-slate-300">{{ [properties.job_title, properties.department].filter(Boolean).join(' · ') }}</p>
                  <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5 mt-2 text-xs text-slate-400">
                    <span v-if="kind === 'users' && properties.user_principal_name">{{ properties.user_principal_name }}</span>
                    <span v-if="properties.source_platform_name" class="inline-flex items-center gap-1"><Globe class="w-3 h-3" />{{ properties.source_platform_name }}</span>
                    <span v-if="properties.account_enabled != null" :class="properties.account_enabled ? 'text-emerald-400' : 'text-slate-500'">● {{ properties.account_enabled ? 'Enabled' : 'Disabled' }}</span>
                    <span v-if="properties.permission_type">{{ properties.permission_type }}</span>
                    <span v-if="properties.consent_type">{{ properties.consent_type === 'Principal' ? 'Individual user consent' : 'Tenant-wide consent' }}</span>
                  </div>
                </div>
              </div>
              <div class="flex gap-2 shrink-0">
                <RouterLink v-if="graphSeed" class="detail-action" :to="exploreLocation(graphSeed.kind, graphSeed.id, graphSeed.platform_id)" title="Open full graph explorer"><Network class="w-4 h-4" /><span class="hidden sm:inline">Full explorer</span></RouterLink>
                <a v-if="portalUrl" class="detail-action" :href="portalUrl" target="_blank" rel="noopener noreferrer" title="Open in Azure portal"><Cloud class="w-4 h-4" /><span class="hidden sm:inline">Azure portal</span></a>
                <button class="detail-action" @click="copy(locationHref, 'link')" :title="copied === 'link' ? 'Link copied' : 'Copy page link'"><component :is="copied === 'link' ? Check : Link2" class="w-4 h-4" /></button>
                <button class="detail-action" @click="load" title="Refresh details" :disabled="loading"><RefreshCw :class="['w-4 h-4', loading && 'animate-spin']" /></button>
              </div>
            </div>
            <p v-if="properties.description" class="mt-4 max-w-4xl text-sm text-slate-400 leading-relaxed">{{ properties.description }}</p>
            <div class="flex flex-wrap gap-2 mt-5 items-center">
              <span class="text-xs text-slate-400 mr-1">{{ kind === 'permissions' ? 'Observed risk' : kind === 'apps' ? 'Privilege risk' : 'Risk' }}</span>
              <RiskBadge v-if="properties.risk_level" :level="properties.risk_level" /><span v-else class="text-xs text-slate-500">Not rated</span>
              <span v-if="properties.risk_score != null" class="text-xs font-mono text-slate-400">{{ properties.risk_score }}/100</span>
              <template v-for="dimension in ['direct','inherited','exposure']" :key="dimension">
                <template v-if="kind !== 'users' && properties[dimension+'_risk_level'] && properties[dimension+'_risk_level'] !== 'none'">
                  <span class="text-xs text-slate-400 capitalize">{{ dimension }}</span>
                  <RiskBadge :level="properties[dimension+'_risk_level']" />
                </template>
              </template>
              <template v-if="properties.hygiene_risk_level && properties.hygiene_risk_level !== 'none'"><span class="w-px h-4 bg-slate-700 mx-2" /><span class="text-xs text-slate-400">Hygiene</span><RiskBadge :level="properties.hygiene_risk_level" /></template>
              <template v-if="properties.data_blast_radius_level"><span class="w-px h-4 bg-slate-700 mx-2" /><span class="text-xs text-slate-400">Data Blast Radius</span><RiskBadge :level="properties.data_blast_radius_level" /></template>
              <span v-if="properties.last_seen_at || properties.collected_at" class="text-xs text-slate-500 sm:ml-auto">Observed {{ date(properties.last_seen_at || properties.collected_at) }}</span>
            </div>
          </div>
          <div class="px-6 sm:px-8 py-3 bg-slate-950/20 border-t border-white/5 flex items-center gap-2 text-xs min-w-0">
            <span class="text-slate-500 shrink-0">{{ idLabel }}</span><code class="text-slate-400 truncate" :title="entity.id">{{ entity.id }}</code>
            <button class="text-slate-500 hover:text-indigo-300 shrink-0" @click="copy(entity.id, 'id')" :title="copied === 'id' ? 'Identifier copied' : 'Copy identifier'"><component :is="copied === 'id' ? Check : Copy" class="w-3 h-3" /></button>
          </div>
        </header>

        <div v-if="kind !== 'users'" class="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div v-for="stat in stats" :key="stat.label" class="card px-4 py-3.5 flex items-center justify-between gap-2">
            <div><p class="text-xs text-slate-500 mb-1">{{ stat.label }}</p><p class="text-xl font-semibold tabular-nums tracking-tight">{{ stat.value }}</p></div>
            <component :is="stat.icon" class="w-5 h-5 text-slate-600" />
          </div>
        </div>
        <div class="sticky top-0 z-10 flex items-center gap-4 border-b border-slate-700/60 bg-[#0f172a]/95 backdrop-blur">
        <nav class="flex gap-1 flex-1 min-w-0 overflow-x-auto" role="tablist" aria-label="Entity sections">
          <button v-for="item in tabs" :key="item.id" :id="`tab-${item.id}`" role="tab" :tabindex="tab === item.id ? 0 : -1" @keydown="onTabKey($event, item.id)" :aria-selected="tab === item.id" :aria-controls="`panel-${item.id}`" @click="openOverviewTab(item.id)" :class="['px-4 py-3 text-xs font-medium border-b-2 whitespace-nowrap transition-colors', tab === item.id ? 'border-indigo-400 text-indigo-300' : 'border-transparent text-slate-500 hover:text-slate-300']">{{ item.label }}<span v-if="item.count != null" class="ml-2 text-xs font-mono opacity-70">{{ item.count.toLocaleString() }}</span></button>
        </nav>
        <LiveActions v-if="kind === 'users' && entity.platform_id" class="shrink-0" :user="{ objectId: entity.id, platformId: entity.platform_id }" :name="entity.name" />
        </div>
        <div :id="`panel-${tab}`" role="tabpanel" :aria-labelledby="`tab-${tab}`">
          <ReachPanel v-if="tab === 'outgoing' || tab === 'incoming'" :key="[entityId, platform, tab].join('/')" :entity="entity" :outgoing="tab === 'outgoing'" :initial-provider="reachSource" />
          <UserOverview v-else-if="tab === 'overview' && kind === 'users'" :detail="detail" @tab="openOverviewTab" @relation="showRelationships" @finding="openFinding" />
          <div v-else-if="tab === 'overview'" class="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
            <section class="card p-5 xl:col-span-2">
              <h2 class="section-title"><Fingerprint class="w-4 h-4 text-slate-500" />Identity & configuration</h2>
              <dl class="grid sm:grid-cols-2 gap-x-8">
                <div v-for="field in fields" :key="field.key" class="py-3 border-b border-slate-700/30 min-w-0">
                  <dt class="text-xs text-slate-500 mb-1.5">{{ field.label }}</dt>
                  <dd class="text-xs text-slate-300 break-words">
                    <EntityLink v-if="propertyReference(field.key)" :entity="propertyReference(field.key)!" />
                    <span v-else :class="field.key.includes('id') && 'font-mono text-xs'">{{ field.key.includes('datetime') || field.key.endsWith('_at') ? date(properties[field.key]) : displayValue(properties[field.key]) }}</span>
                  </dd>
                </div>
              </dl>
              <div v-if="kind === 'apps'" class="mt-4 rounded-lg bg-indigo-400/5 border border-indigo-400/10 p-3 text-xs text-slate-400 leading-relaxed">Privilege risk comes from observed grants. Delegated access includes the authorized user's context; recent sign-in activity is not required. Ownership and credential hygiene are scored separately.</div>
              <div v-if="properties.unclassified_permission_count" class="mt-3 flex gap-2 text-xs text-amber-300/80"><AlertTriangle class="w-4 h-4 shrink-0" />{{ properties.unclassified_permission_count }} grant(s) need a complete permission or delegation assessment.</div>
            </section>
            <div class="space-y-5">
              <section v-if="properties.data_blast_radius_level" class="card p-5">
                <h2 class="section-title"><Database class="w-4 h-4 text-slate-500" />Data Blast Radius<RiskBadge class="ml-auto" :level="properties.data_blast_radius_level" /></h2>
                <div v-for="account in blastAccounts" :key="account.id" class="py-2 flex items-center justify-between gap-3"><EntityLink :entity="account" icon /><RiskBadge :level="account.properties?.data_blast_radius_level" /></div>
              </section>
              <section v-if="detail.identities?.length && kind !== 'personas'" class="card p-5"><h2 class="section-title"><Fingerprint class="w-4 h-4 text-slate-500" />Identity spine</h2><div v-for="identity in detail.identities" :key="identity.id" class="py-2"><EntityLink :entity="identity" icon /></div></section>
              <section v-if="detail.resources?.length" class="card p-5"><h2 class="section-title"><Globe class="w-4 h-4 text-slate-500" />Resource APIs</h2><div v-for="resource in detail.resources" :key="resource.id" class="py-2"><EntityLink :entity="resource" icon /><p class="mt-1 text-xs text-slate-500">{{ resource.properties?.source_platform_name }}</p></div></section>
              <section v-if="kind === 'apps' || detail.owners?.length" class="card p-5"><h2 class="section-title"><Users class="w-4 h-4 text-slate-500" />Owners <span class="ml-auto font-mono text-slate-500">{{ detail.owners.length }}</span></h2><p v-if="!detail.owners.length" class="text-xs text-slate-500">No owners have been collected.</p><div v-for="owner in detail.owners" :key="owner.id" class="py-2.5 border-b border-slate-700/30 last:border-0"><EntityLink :entity="owner" icon /><p v-if="owner.subtitle !== owner.id" class="text-xs text-slate-500 mt-1 truncate">{{ owner.subtitle }}</p></div></section>
              <section class="card p-5"><h2 class="section-title"><Network class="w-4 h-4 text-slate-500" />Connections</h2><div v-if="!detail.relationship_summary.length" class="empty-small">No connected objects in this snapshot.</div><button v-for="summary in detail.relationship_summary.slice(0, 7)" :key="summary.relation + summary.outgoing" @click="showRelationships(summary.relation)" class="w-full text-left flex items-center justify-between py-2 text-xs text-slate-400 hover:text-indigo-300"><span>{{ relationshipLabel(summary.relation, summary.outgoing) }}</span><span class="font-mono text-slate-500">{{ summary.count.toLocaleString() }} <ChevronRight class="w-3 h-3 inline" /></span></button></section>
            </div>
            <section v-if="detail.findings.length" class="card p-5 xl:col-span-3"><div class="flex items-center justify-between mb-4"><h2 class="section-title !mb-0"><ShieldCheck class="w-4 h-4 text-slate-500" />What needs attention</h2><span class="text-xs text-slate-500">{{ detail.findings.length }} findings</span></div><div class="grid md:grid-cols-3 gap-3"><button v-for="finding in detail.findings" :key="finding.id" class="rounded-lg bg-surface p-3 text-left hover:bg-slate-700/40" @click="openFinding(finding.id)"><div class="flex items-start gap-2 justify-between"><p class="text-xs text-slate-300 leading-relaxed">{{ finding.rule_display || humanize(finding.rule_name) }}</p><RiskBadge :level="finding.risk_level" /></div><p class="text-xs text-slate-500 uppercase tracking-wider mt-3">{{ finding.risk_category || 'Risk finding' }}</p></button></div></section>
            <section class="card p-5 xl:col-span-3"><div class="flex items-center justify-between mb-4"><h2 class="section-title !mb-0"><Layers class="w-4 h-4 text-slate-500" />Connected objects</h2><button class="text-xs text-indigo-300" @click="showRelationships('')">Explore relationships →</button></div><div class="grid md:grid-cols-2 lg:grid-cols-3 gap-3"><div v-for="(row,index) in detail.relationships.items.slice(0,6)" :key="index" class="p-3 rounded-lg bg-surface min-w-0"><p class="text-xs uppercase tracking-wider text-slate-500 mb-2">{{ row.label }}</p><EntityLink :entity="row.entity" icon /></div></div><p v-if="!detail.relationships.items.length" class="empty-small">No relationships have been collected.</p></section>
          </div>

          <section v-else-if="tab === 'graph' && graphSeed" class="card h-[70vh] p-3">
            <GraphExplorer :seed="graphSeed" compact @focus="openFocus" />
          </section>
          <section v-else-if="relationshipTab" class="card overflow-hidden">
            <div class="p-4 flex flex-wrap items-center gap-3 border-b border-slate-700/50"><div class="relative flex-1 min-w-[180px] max-w-sm"><Search class="w-4 h-4 absolute left-3 top-2.5 text-slate-500" /><input v-model="relationshipSearch" class="input-base !pl-9 !text-xs" placeholder="Find a connected object…" aria-label="Search relationships" /></div><select v-if="tab === 'relationships'" v-model="relationFilter" class="input-base !w-auto !text-xs" aria-label="Relationship type"><option value="">All relationships</option><option v-for="relation in uniqueRelations" :key="relation" :value="relation">{{ humanize(relation) }}</option></select><span class="text-xs text-slate-500 ml-auto">{{ relationships.total.toLocaleString() }} connections</span><ExportMenu :source="relationshipsExport" :filename="`${entity.name}-relationships`" :disabled="!relationships.total" hint="All connections matching the current search and type" /></div>
            <div v-if="relationshipsLoading" class="p-8"><AppSpinner /></div>
            <div v-else-if="relationshipError" class="p-8 text-center text-sm text-amber-300">Could not load relationships. <button class="underline" @click="loadRelationships">Retry</button></div>
            <div v-else class="overflow-x-auto"><table class="detail-table"><thead><tr><th>Object</th><th>Relationship</th><th>Type</th><th>Risk</th><th>Platform</th></tr></thead><tbody><tr v-for="(row,i) in relationships.items" :key="i"><td class="max-w-[400px]"><EntityLink :entity="row.entity" icon /><p class="text-xs text-slate-600 font-mono truncate mt-1">{{ row.entity.subtitle }}</p></td><td>{{ row.label }}<p class="text-xs text-slate-500">{{ row.properties.capabilities?.join(' · ') }} {{ row.properties.collected }}</p></td><td>{{ row.entity.type_label }}</td><td><RiskBadge :level="row.entity.risk_level" /></td><td>{{ row.entity.properties?.source_platform_name || (row.entity.platform_id ? `Platform ${row.entity.platform_id}` : 'Global catalog') }}</td></tr></tbody></table><p v-if="!relationships.items.length" class="empty-small p-10">No matching relationships.</p></div>
            <div class="p-4 border-t border-slate-700/40 flex items-center justify-between text-xs text-slate-500"><span>{{ relationships.total ? relationshipOffset + 1 : 0 }}–{{ Math.min(relationshipOffset + 50, relationships.total) }} of {{ relationships.total.toLocaleString() }}</span><div class="flex gap-2"><button class="detail-action !px-3" :disabled="!relationshipOffset || relationshipsLoading" @click="relationshipOffset -= 50">Previous</button><button class="detail-action !px-3" :disabled="relationshipOffset + 50 >= relationships.total || relationshipsLoading" @click="relationshipOffset += 50">Next</button></div></div>
          </section>

          <div v-else-if="tab === 'access'" class="space-y-5">
            <section v-if="detail.access.granted_total" class="card overflow-hidden"><div class="p-5 flex justify-between"><h2 class="section-title !mb-0"><ShieldCheck class="w-4 h-4" />Granted permissions</h2><div class="flex items-center gap-3"><span class="text-xs text-slate-500">{{ detail.access.granted_total }} grants</span><ExportMenu compact :source="grantedExport" :filename="`${entity.name}-granted-permissions`" :hint="exportShownHint(detail.access.granted.length, detail.access.granted_total)" /></div></div><div class="overflow-x-auto"><table class="detail-table"><thead><tr><th>Permission</th><th>Access</th><th>Effective risk</th><th>Service principal</th></tr></thead><tbody><tr v-for="(row,i) in detail.access.granted" :key="i"><td><EntityLink :entity="row.permission" /><p class="text-xs text-slate-500 mt-1"><EntityLink v-if="row.resource" :entity="row.resource" /><span v-else>{{ row.permission.properties?.api_name }}</span></p></td><td>{{ row.grant_type }}</td><td :title="row.reason || undefined"><RiskBadge :level="row.risk_level" /><p v-if="row.risk_level === 'unknown' && row.reason" class="mt-1 text-xs text-slate-400 whitespace-normal">{{ row.reason }}</p></td><td><EntityLink :entity="row.principal" /></td></tr></tbody></table></div><p v-if="detail.access.granted_total > detail.access.granted.length" class="p-4 text-xs text-slate-500">Showing the first {{ detail.access.granted.length }} grants. Explore the service principal's relationships for more.</p></section>
            <section v-if="detail.access.requested_total" class="card p-5"><h2 class="section-title"><Box class="w-4 h-4" />Declared permission requests <span class="ml-auto text-slate-500">{{ detail.access.requested_total }}</span><ExportMenu compact :source="requestedExport" :filename="`${entity.name}-permission-requests`" :hint="exportShownHint(detail.access.requested.length, detail.access.requested_total)" /></h2><p class="text-xs text-slate-500 mb-4">Requests describe intended access. They do not prove consent and do not elevate privilege risk on their own.</p><div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-2"><div v-for="permission in detail.access.requested" :key="permission.id" class="rounded-lg bg-surface p-3 min-w-0"><EntityLink :entity="permission" /><p class="mt-1 text-xs text-slate-500">{{ permission.properties?.permission_type }} · {{ permission.properties?.api_name }}</p></div></div><p v-if="detail.access.requested_total > detail.access.requested.length" class="mt-3 text-xs text-slate-500">Showing the first {{ detail.access.requested.length }} requests. Use relationships to explore the complete list.</p></section>
            <section v-if="detail.access.delegations_total" class="card p-5"><h2 class="section-title"><Link2 class="w-4 h-4" />Delegated consent <span class="ml-auto text-slate-500">{{ detail.access.delegations_total.toLocaleString() }} scope grants</span><ExportMenu compact :source="delegationsExport" :filename="`${entity.name}-delegated-consent`" :hint="exportShownHint(detail.access.delegations.length, detail.access.delegations_total)" /></h2><p class="text-xs text-slate-500 mb-4">Consent authorizes access in a user's context. Recent activity is not required. Tenant-wide consent applies to eligible users.</p><div class="space-y-3"><article v-for="(row,i) in detail.access.delegations" :key="i" class="rounded-xl bg-surface border border-slate-700/40 p-4"><div class="flex justify-between gap-3"><EntityLink :entity="row.permission" icon /><RiskBadge :level="row.risk_level" /></div><div class="flex flex-wrap gap-x-5 gap-y-2 mt-3 text-xs"><span class="text-slate-500">{{ row.grant.properties?.consent_type === 'AllPrincipals' ? 'Tenant-wide consent' : 'Authorized user' }} <EntityLink v-if="row.user" :entity="row.user" /></span><span v-if="row.resource" class="text-slate-500">API <EntityLink :entity="row.resource" /></span><span class="text-slate-500">Client <EntityLink :entity="row.client" /></span></div><p class="text-xs text-slate-400 mt-3">{{ row.reason || 'This context has not been assessed yet.' }}</p><div v-if="row.roles.length" class="flex flex-wrap gap-3 mt-2 text-xs"><EntityLink v-for="role in row.roles" :key="role.id" :entity="role" icon /></div><div class="flex items-center justify-between mt-3 pt-3 border-t border-slate-700/40 text-xs text-slate-500"><span>{{ row.roles_complete ? 'Role snapshot collected' : 'Role context incomplete' }}</span><EntityLink :entity="row.grant">Open consent record</EntityLink></div></article></div><p v-if="detail.access.delegations_total > detail.access.delegations.length" class="mt-4 text-xs text-slate-500">Showing the first {{ detail.access.delegations.length }} scope grants. The complete consent records are available in relationships.</p></section>
            <div v-if="!hasAccess" class="card p-12 text-center text-sm text-slate-500">No permission or consent data has been collected for this object.</div>
          </div>

          <div v-else-if="tab === 'findings'" class="space-y-3">
            <div v-if="detail.findings.length" class="flex items-center justify-end gap-3"><span class="text-xs text-slate-500">{{ detail.findings.length }} findings</span><ExportMenu :source="findingsExport" :filename="`${entity.name}-findings`" /></div>
            <div v-if="!detail.findings.length" class="card p-12 text-center"><ShieldCheck class="w-9 h-9 text-emerald-400/60 mx-auto mb-3" /><p class="text-sm text-slate-300">No rule findings in the current evaluation.</p><p class="text-xs text-slate-500 mt-2">This does not establish that all permissions or authorization paths have been reviewed.</p></div>
            <article v-for="finding in detail.findings" :id="`finding-${finding.id}`" :key="finding.id" class="card p-5"><div class="flex gap-3 items-start justify-between"><div><p class="text-xs uppercase tracking-wider text-slate-500 mb-1.5">{{ finding.risk_category || 'Risk finding' }}</p><button class="text-left text-sm font-medium text-indigo-300 hover:underline" :aria-expanded="selectedFindingId === finding.id" @click="openFinding(finding.id)">{{ finding.rule_display || humanize(finding.rule_name) }}</button><button class="block text-xs font-mono text-slate-500 hover:text-indigo-300 mt-1" :aria-label="`Show path for finding ${finding.id}`" @click="openFinding(finding.id)">{{ finding.id }}</button><EntityLink v-if="finding.rule_id" :entity="{ kind: 'rules', id: finding.rule_id, name: 'View rule' }" /></div><RiskBadge :level="finding.risk_level" /></div><div v-if="selectedFindingId === finding.id" class="mt-4 border-t border-slate-700/40 pt-4"><h3 class="text-sm font-medium text-slate-200 mb-2">Finding path</h3><div v-if="findingGraphLoading" class="h-72 flex items-center justify-center"><AppSpinner /></div><div v-else-if="findingGraphError" class="text-xs text-amber-300">{{ findingGraphError }} <button class="underline" @click="loadFindingGraph(finding.id)">Retry</button></div><template v-else-if="findingGraph"><div v-if="findingGraph.has_path" class="h-[420px] min-h-0"><GraphExplorer :elements="findingGraph" layout="columns" allow-focus /></div><p v-else class="text-xs text-slate-400">This finding has no connected path in the current graph. Its recorded evidence is shown below.</p></template></div><FindingEvidence :evidence="finding.evidence" /><p v-if="finding.evaluated_at" class="text-xs text-slate-600 mt-4">Evaluated {{ date(finding.evaluated_at) }}</p></article>
          </div>
          <PermissionRiskPanel v-else-if="tab === 'risk' && kind === 'permissions'" :permission="permissionContext" :observed-level="properties.risk_level" :unclassified="properties.unclassified_edge_count" :platform-id="platform" />
          <section v-else-if="tab === 'properties'" class="card p-5"><div class="flex items-center justify-between mb-5"><h2 class="section-title !mb-0"><Layers class="w-4 h-4" />Collected properties</h2><div class="flex items-center gap-3"><span class="text-xs text-slate-500">{{ Object.keys(properties).length }} fields</span><ExportMenu compact :source="propertiesExport" :filename="`${entity.name}-properties`" /></div></div><dl class="grid md:grid-cols-2 gap-x-10"><div v-for="(value,key) in properties" :key="key" class="py-3 border-b border-slate-700/30 min-w-0"><dt class="text-xs text-slate-500 mb-1">{{ humanize(String(key)) }}</dt><dd class="text-xs font-mono text-slate-300 whitespace-pre-wrap break-all"><EntityLink v-if="propertyReference(String(key))" :entity="propertyReference(String(key))!" /> <span v-else>{{ displayValue(value) }}</span></dd></div></dl></section>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import investigate from '@/assets/illustrations/investigate.webp'
import disconnected from '@/assets/illustrations/disconnected.webp'
import ReachPanel from '@/components/entity/ReachPanel.vue'
import { computed, ref, watch, onBeforeUnmount, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Box, Users, ShieldCheck, Globe, Fingerprint, Link2, Layers, Network, Copy, Check, RefreshCw, Search, ChevronRight, AlertTriangle, KeyRound, Cloud, Database } from 'lucide-vue-next'
import { azurePortalUrl } from '@/lib/azure-portal'
import EntityLink from '@/components/entity/EntityLink.vue'
import RiskBadge from '@/components/ui/RiskBadge.vue'
import LiveActions from '@/components/user/LiveActions.vue'
import UserOverview from '@/components/user/UserOverview.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import GraphExplorer from '@/components/graph/GraphExplorer.vue'
import FindingEvidence from '@/components/risk-rules/FindingEvidence.vue'
import ExportMenu from '@/components/ui/ExportMenu.vue'
import PermissionRiskPanel from '@/components/permission-risk/PermissionRiskPanel.vue'
import { MAX_EXPORT_ROWS, type ExportColumn, type ExportSource } from '@/lib/export'
import { entityKinds, entityHref, exploreLocation, humanize, displayValue, type EntityKind, type EntityRef } from '@/lib/entities'
import { entityApi, type EntityDetail, type RelationshipPage, type FindingGraph } from '@/lib/entity-api'

const route = useRoute()
const router = useRouter()
const kind = computed(() => (route.params.entityKind || 'objects') as EntityKind)
const entityId = computed(() => String(route.params.entityId || ''))
const platform = computed(() => route.query.platform_id ? Number(route.query.platform_id) : undefined)
const detail = ref<EntityDetail | null>(null)
const entity = computed(() => detail.value?.entity)
const properties = computed(() => entity.value?.properties || {})
// Personas aren't Entra objects themselves — link to their first Entra identity
// (SP / user). Everything else links to its own portal blade when it has one.
const portalUrl = computed(() => {
  const e = entity.value
  if (!e) return null
  if (kind.value === 'personas') {
    const ident = detail.value?.identities?.find((i) => azurePortalUrl(i.kind, i.properties, i.id))
    return ident ? azurePortalUrl(ident.kind, ident.properties, ident.id) : null
  }
  return azurePortalUrl(kind.value, properties.value, e.id)
})
// Which accounts a persona's Data Blast Radius comes from.
const blastAccounts = computed(() => (detail.value?.identities ?? []).filter((i) => i.properties?.data_blast_radius_level))
const config = computed(() => entityKinds[kind.value] || entityKinds.objects)
const loading = ref(false), error = ref(false), notFound = ref(false)
const tab = ref(route.hash === '#risk' ? 'risk' : 'overview')
const selectedFindingId = ref<string | null>(null)
const findingGraph = ref<FindingGraph | null>(null)
const findingGraphLoading = ref(false)
const findingGraphError = ref('')
let findingRequest = 0
async function loadFindingGraph(id: string) {
  const version = ++findingRequest
  findingGraph.value = null
  findingGraphError.value = ''
  findingGraphLoading.value = true
  try {
    const result = await entityApi.findingGraph(kind.value, entityId.value, id, platform.value)
    if (version === findingRequest) findingGraph.value = result
  } catch {
    if (version === findingRequest) findingGraphError.value = 'Could not load this finding path.'
  } finally {
    if (version === findingRequest) findingGraphLoading.value = false
  }
}
function openFinding(id: string) {
  tab.value = 'findings'
  if (selectedFindingId.value !== id) {
    selectedFindingId.value = id
    loadFindingGraph(id)
  }
  nextTick(() => document.getElementById(`finding-${id}`)?.scrollIntoView({ block: 'nearest' }))
}
// Every inventory object can seed the graph.
const graphSeed = computed(() => (entity.value
  ? { kind: entity.value.kind, id: entity.value.id, platform_id: entity.value.platform_id }
  : null))
function openFocus(ref: EntityRef) {
  router.push(exploreLocation(ref.kind, ref.id, ref.platform_id))
}
const copied = ref(''), locationHref = computed(() => window.location.href)
let copyTimer: ReturnType<typeof setTimeout> | undefined
let requestVersion = 0
const scrollRoot = ref<HTMLElement | null>(null)
const browseHref = computed(() => kind.value === 'azure_devops' ? `/inventory/devops?section=${properties.value.object_type}&platform=${entity.value?.platform_id}` : kind.value === 'personas' ? '/identities' : kind.value === 'aws' ? `/inventory/aws?section=${properties.value.object_type ?? 'overview'}` : kind.value === 'directory' ? `/inventory/directory?section=${properties.value.object_type ?? 'user'}` : ['apps','service-principals','users','groups','permissions','credentials'].includes(kind.value) ? `/inventory/${kind.value}` : '/inventory/apps')
const idLabel = computed(() => (({ apps:'App ID',credentials:'Key ID',permissions:'Permission ID',delegations:'Grant ID',roles:'Assignment',tenants:'Tenant ID',personas:'Identity ID' } as Partial<Record<EntityKind,string>>)[kind.value] || 'Object ID'))
const hasAccess = computed(() => Boolean(detail.value && (detail.value.access.requested_total || detail.value.access.granted_total || detail.value.access.delegations_total)))
const reachSource = ref('')
function openOverviewTab(id: string) {
  reachSource.value = id === 'azure' ? 'azure' : ''
  tab.value = id === 'azure' ? 'outgoing' : id
}
const outgoingReach = computed(() => detail.value?.reach?.outgoing)
const incomingReach = computed(() => detail.value?.reach?.incoming)
const tabs = computed(() => [
  { id:'overview',label:'Overview' },
  ...(outgoingReach.value ? [{id:'outgoing',label:'What it can reach'}] : []),
  ...(incomingReach.value ? [{id:'incoming',label:'Who has access'}] : []),
  { id:'relationships',label:'Relationships',count:detail.value?.relationships.total || 0 },
  ...(hasAccess.value ? [{ id:'access',label:'Access & consent' }] : []),
  ...(graphSeed.value ? [{id:'graph',label:'Graph'}] : []),
  { id:'findings',label:'Risk findings',count:detail.value?.findings.length ?? 0 },
  ...(kind.value === 'permissions' ? [{ id:'risk',label:'Risk statements' }] : []),
  { id:'properties',label:'Properties' },
])
const permissionContext = computed(() => ({
  id: entity.value?.id ?? '',
  name: properties.value.permission_name ?? entity.value?.name ?? '',
  api_app_id: properties.value.api_app_id ?? null,
  api_name: properties.value.api_name ?? null,
  type: properties.value.permission_type ?? null,
}))
const stats = computed(() => {
  const d = detail.value
  if (!d) return []
  const count = (r: string, outgoing?: boolean) => d.relationship_summary.filter(s => s.relation === r && (outgoing == null || s.outgoing === outgoing)).reduce((sum,s) => sum+s.count,0)
  if (kind.value === 'credentials') {
    const expiry=properties.value.expires_at || properties.value.end_datetime
    const days=expiry ? Math.ceil((new Date(expiry).getTime()-Date.now())/86400000) : null
    return [{label:'Credential type',value:entity.value?.labels?.includes('EntraIDCertificate')?'Certificate':'Client secret',icon:KeyRound},{label:'Validity',value:days==null?'Unknown':days<=0?'Expired':'Active',icon:ShieldCheck},{label:'Expiry',value:days==null?'Not collected':days<=0?`${Math.abs(days)}d ago`:`In ${days}d`,icon:RefreshCw},{label:'Connected objects',value:d.relationships.total,icon:Network}]
  }
  if (kind.value === 'permissions') return [{label:'App requests',value:count('REQUESTS_PERMISSION',false).toLocaleString(),icon:Box},{label:'Granted to',value:(count('GRANTED_SCOPE',false)+count('GRANTED_APP_ROLE',false)).toLocaleString(),icon:ShieldCheck},{label:'Consent records',value:d.access.delegations_total.toLocaleString(),icon:Link2},{label:'Connections',value:d.relationships.total.toLocaleString(),icon:Network}]
  if (kind.value === 'aws') {
    const p = properties.value, number = (v: unknown) => Number(v ?? 0).toLocaleString()
    const facts = p.object_type === 'secret' ? [{label:'Can read it',value:number(p.read_secret_identities),icon:Users}]
      : ['user','role'].includes(p.object_type) ? [{label:'Administrator',value:p.is_admin?'Yes':p.is_admin_potential?'Depends':'No',icon:ShieldCheck},{label:'Secrets it can read',value:number(p.read_secret_count),icon:KeyRound}] : []
    return [...facts,{label:'Account',value:p.account_id ?? '—',icon:Cloud},{label:'Connected objects',value:d.relationships.total.toLocaleString(),icon:Network},{label:'Findings',value:d.findings.length,icon:ShieldCheck}].slice(0,4)
  }
  if (kind.value === 'groups') return [{label:'Members',value:count('MEMBER_OF',false).toLocaleString(),icon:Users},{label:'Parent groups',value:count('MEMBER_OF',true),icon:Layers},{label:'Owned identities',value:count('OWNED_BY',false),icon:Box},{label:'Findings',value:d.findings.length,icon:ShieldCheck}]
  return [{label:'Granted permissions',value:d.access.granted_total.toLocaleString(),icon:ShieldCheck},{label:'Consent scopes',value:d.access.delegations_total.toLocaleString(),icon:Link2},{label:'Connected objects',value:d.relationships.total.toLocaleString(),icon:Network},{label:'Findings',value:d.findings.length,icon:KeyRound}]
})
const fieldNames: Partial<Record<EntityKind, string[]>> = {
  apps:['app_id','application_object_id','sign_in_audience','publisher_domain','home_tenant_id','created_datetime','source_platform_name','last_risk_evaluated_at'],
  'service-principals':['object_id','app_id','service_principal_type','account_enabled','app_role_assignment_required','app_owner_organization_id','source_platform_name','last_seen_at'],
  groups:['object_id','mail','security_enabled','mail_enabled','group_types','created_datetime','source_platform_name','last_seen_at'],
  credentials:['key_id','display_name','start_datetime','end_datetime','expires_at','hint','thumbprint','source_platform_name'],
  permissions:['permission_id','permission_name','permission_type','api_name','api_app_id','admin_consent_required','risk_classification_status','risk_policy_version'],
  delegations:['grant_id','consent_type','principal_id','client_id','resource_id','scopes','collected_at','tenant_id'],
  roles:['role_name','assignment_id','user_id','scope','is_builtin','via_group_id','template_id','collected_at'],
  tenants:['tenant_id','display_name','source_platform_name','last_seen_at'],personas:['id','kind','source_platform_name','last_risk_evaluated_at'],
}
const awsFields = ['arn','account_id','region','description','role_kind','path','created_at','last_used','password_last_used','mfa_enabled','last_changed','last_accessed','rotation_enabled','policy_type','status']
const fields = computed(() => ((kind.value === 'azure_devops' ? Object.keys(properties.value).filter(k => !['uid','source_platform_id','display_name'].includes(k)) : kind.value === 'aws' ? awsFields.filter((key) => properties.value[key] != null) : fieldNames[kind.value]) || Object.keys(properties.value).slice(0,10)).map(key => ({ key,label:({ application_object_id:'Object ID',app_id:'App ID',api_app_id:'API App ID',user_principal_name:'User principal name',principal_id:'Authorized user',via_group_id:'Assigned through group' } as Record<string,string>)[key] || humanize(key) })))
function propertyReference(key: string): EntityRef | null {
  const value = properties.value[key]
  if (!value) return null
  const kinds: Record<string, EntityKind> = { principal_id:'users',user_id:'users',client_id:'service-principals',resource_id:'service-principals',via_group_id:'groups',home_tenant_id:'tenants',tenant_id:'tenants' }
  if (key === 'app_id' && kind.value === 'service-principals') return detail.value?.relationships.items.find(row => row.entity.kind === 'apps' && row.entity.id === String(value))?.entity || null
  return kinds[key] ? {kind:kinds[key],id:String(value),name:String(value),platform_id:kinds[key] === 'tenants' ? undefined : entity.value?.platform_id} : null
}
function date(value: any) { if (!value) return 'Not collected'; const parsed = new Date(value); return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}) }
async function copy(text: string, key: string) { try { if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(text); else { const input=document.createElement('textarea');input.value=text;input.style.position='fixed';input.style.opacity='0';document.body.appendChild(input);input.select();const ok=document.execCommand('copy');input.remove();if (!ok) return } copied.value=key;clearTimeout(copyTimer);copyTimer=setTimeout(()=>copied.value='',1800) } catch { copied.value='' } }
async function load() { const version=++requestVersion;loading.value=true;error.value=false;notFound.value=false;try { const data=await entityApi.detail(kind.value,entityId.value,platform.value);if(version!==requestVersion)return;detail.value=data;if(data.entity){if(route.hash==='#incoming' && data.reach?.incoming)tab.value='incoming';relationships.value=data.relationships;document.title=`${data.entity.name} — Unhiro`} } catch(e:any) { if(version!==requestVersion)return;error.value=true;notFound.value=e.response?.status===404 } finally {if(version===requestVersion)loading.value=false} }
const relationshipTab = computed(() => ['relationships','CONTROLS','CONTROLLED_BY'].includes(tab.value))
const activeRelation = computed(() => tab.value === 'relationships' ? relationFilter.value : tab.value)
const relationships = ref<RelationshipPage>({items:[],total:0,offset:0,limit:50})

// ── Export (CSV / JSON) ──
const refCols = (prefix: string, pick: (row: any) => EntityRef | null | undefined): ExportColumn[] => [
  { header: prefix, value: (r) => pick(r)?.name },
  { header: `${prefix} ID`, value: (r) => pick(r)?.id },
  { header: `${prefix} type`, value: (r) => pick(r)?.type_label || (pick(r) ? entityKinds[pick(r)!.kind]?.label : '') },
]
const platformOf = (e?: EntityRef | null) => e?.properties?.source_platform_name || (e?.platform_id ? `Platform ${e.platform_id}` : '')
function exportShownHint(shown: number, total: number) {
  return shown < total ? `Exports the ${shown} loaded of ${total} — use Relationships for the full list` : ''
}
const relationshipsExport: ExportSource = async ({ signal, progress }) => {
  const items: any[] = []
  const limit = 200
  let total = Infinity
  for (let offset = 0; offset < total && offset < MAX_EXPORT_ROWS && !signal.aborted; offset += limit) {
    const page = await entityApi.relationships(kind.value, entityId.value, platform.value, { offset, limit, search: relationshipSearch.value, relation: activeRelation.value })
    total = page.total
    items.push(...page.items)
    progress({ rows: items.length, total: Math.min(total, MAX_EXPORT_ROWS) })
    if (page.items.length < limit) break
  }
  return {
    rows: items,
    truncated: total > MAX_EXPORT_ROWS,
    columns: [
      ...refCols('Object', (r) => r.entity),
      { header: 'Relationship', value: (r) => r.label },
      { header: 'Direction', value: (r) => (r.outgoing ? 'outgoing' : 'incoming') },
      { header: 'Risk', value: (r) => r.entity.risk_level },
      { header: 'Platform', value: (r) => platformOf(r.entity) },
    ],
  }
}
const grantedExport: ExportSource = async () => ({
  rows: detail.value?.access.granted ?? [],
  columns: [
    ...refCols('Permission', (r) => r.permission),
    { header: 'API', value: (r) => r.resource?.name || r.permission.properties?.api_name },
    { header: 'Access', value: (r) => r.grant_type },
    { header: 'Effective risk', value: (r) => r.risk_level },
    { header: 'Risk reason', value: (r) => r.reason },
    ...refCols('Service principal', (r) => r.principal),
  ],
})
const requestedExport: ExportSource = async () => ({
  rows: detail.value?.access.requested ?? [],
  columns: [
    ...refCols('Permission', (r) => r),
    { header: 'Permission type', value: (r) => r.properties?.permission_type },
    { header: 'API', value: (r) => r.properties?.api_name },
    { header: 'Risk', value: (r) => r.risk_level },
  ],
})
const delegationsExport: ExportSource = async () => ({
  rows: detail.value?.access.delegations ?? [],
  columns: [
    ...refCols('Permission', (r) => r.permission),
    { header: 'Consent', value: (r) => (r.grant.properties?.consent_type === 'AllPrincipals' ? 'Tenant-wide' : 'Individual user') },
    ...refCols('User', (r) => r.user),
    ...refCols('Client', (r) => r.client),
    ...refCols('API', (r) => r.resource),
    { header: 'Risk', value: (r) => r.risk_level },
    { header: 'Reason', value: (r) => r.reason },
    { header: 'User roles', value: (r) => r.roles.map((x: EntityRef) => x.name) },
    { header: 'Roles complete', value: (r) => r.roles_complete },
    { header: 'Grant ID', value: (r) => r.grant.id },
  ],
})
const findingsExport: ExportSource = async () => ({
  rows: detail.value?.findings ?? [],
  columns: [
    { header: 'Rule', value: (f) => f.rule_display || f.rule_name },
    { header: 'Rule name', value: (f) => f.rule_name },
    { header: 'Category', value: (f) => f.risk_category },
    { header: 'Risk', value: (f) => f.risk_level },
    { header: 'Score', value: (f) => f.score },
    { header: 'Evaluated at', value: (f) => f.evaluated_at },
    { header: 'Evidence', value: (f) => f.evidence },
  ],
})
const propertiesExport: ExportSource = async () => ({
  rows: Object.entries(properties.value).map(([key, value]) => ({ property: key, value })),
  json: properties.value,
})
const relationshipSearch=ref(''),relationFilter=ref(''),relationshipOffset=ref(0),relationshipsLoading=ref(false),relationshipError=ref(false)
const uniqueRelations = computed(() => [...new Set(detail.value?.relationship_summary.map(s=>s.relation) || [])])
const relationLabels: Record<string,[string,string]> = { USES_MANAGED_IDENTITY:['Runs as','Used by resources'],REALIZES:['App registration','Service principals'],HAS_REGISTRATION:['App registrations','Workload identity'],HAS_IDENTITY:['Accounts','Identity'],OWNED_BY:['Owners','Owned identities'],HAS_CREDENTIAL:['Credentials','Used by'],REQUESTS_PERMISSION:['Requested permissions','Requested by'],GRANTED_APP_ROLE:['Application permissions','Granted to'],GRANTED_SCOPE:['Delegated permissions','Granted to'],HAS_DELEGATED_GRANT:['Delegated consent','Client application'],FOR_USER:['Authorized user','Individual consents'],GRANTS_SCOPE:['Consented scopes','Consent grants'],TO_RESOURCE:['Resource API','API consents'],HAS_DIRECTORY_ROLE:['Directory roles','Assigned user'],MEMBER_OF:['Member of','Members'],CONTAINS:['Contains','Contained in'],HAS_AD_RIGHT:['Rights on objects','Principals with rights'],HAS_INHERITABLE_AD_RIGHT:['Rights on everything below','Principals with rights on what is below'],APPLIES_POLICY_TO:['Applies to','Group policies'],ALLOWED_TO_DELEGATE:['Can impersonate users on','Can be reached by delegation from'],ALLOWED_TO_ACT:['Can impersonate users on','Can be reached by delegation from'],CAN_READ_PASSWORD:['Can read password of','Password readable by'],HAS_SID_HISTORY:['Former identities','Now held by'],TRUSTS:['Trusts','Trusted by'],PUBLISHED_BY:['Published by','Certificate templates'],DEFINED_BY:['Resource API','Exposed permissions'] }
function relationshipLabel(relation: string,outgoing:boolean) { return relationLabels[relation]?.[outgoing?0:1] || humanize(relation) }
function onTabKey(event: KeyboardEvent,id:string){ const index=tabs.value.findIndex(t=>t.id===id); const next=event.key==='ArrowRight'?(index+1)%tabs.value.length:event.key==='ArrowLeft'?(index-1+tabs.value.length)%tabs.value.length:event.key==='Home'?0:event.key==='End'?tabs.value.length-1:-1; if(next<0)return;event.preventDefault();tab.value=tabs.value[next].id;nextTick(()=>document.getElementById(`tab-${tab.value}`)?.focus()) }
function showRelationships(relation:string){relationFilter.value=relation;tab.value='relationships';relationshipOffset.value=0}
let relVersion=0,searchTimer: ReturnType<typeof setTimeout> | undefined
async function loadRelationships(){ const version=++relVersion;relationshipsLoading.value=true;relationshipError.value=false;try{const result=await entityApi.relationships(kind.value,entityId.value,platform.value,{offset:relationshipOffset.value,limit:50,search:relationshipSearch.value,relation:activeRelation.value});if(version===relVersion)relationships.value=result}catch{if(version===relVersion)relationshipError.value=true}finally{if(version===relVersion)relationshipsLoading.value=false} }
watch(tab,()=>{relationshipOffset.value=0})
watch([tab,relationFilter,relationshipOffset],()=>{if(relationshipTab.value)loadRelationships()})
watch(relationshipSearch,()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>{relationshipOffset.value=0;loadRelationships()},250)})

watch([kind,entityId,platform],()=>{relVersion++;findingRequest++;selectedFindingId.value=null;findingGraph.value=null;findingGraphLoading.value=false;detail.value=null;reachSource.value='';tab.value=route.hash==='#risk'&&kind.value==='permissions'?'risk':'overview';relationshipOffset.value=0;relationFilter.value='';relationshipSearch.value='';scrollRoot.value?.scrollTo(0,0);load()},{immediate:true})
onBeforeUnmount(()=>{requestVersion++;relVersion++;findingRequest++;clearTimeout(copyTimer);clearTimeout(searchTimer)})
</script>

<style scoped>
.entity-banner { background: radial-gradient(ellipse at 4% 0%,rgba(99,102,241,.13),transparent 65%),linear-gradient(125deg,#172037,#111c2d); }
.section-title { @apply text-sm font-medium text-slate-200 flex items-center gap-2 mb-4; }
.detail-action { @apply inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700/70 bg-slate-900/40 p-2 text-xs text-slate-400 hover:text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-30 disabled:cursor-not-allowed; }
.empty-small { @apply text-xs text-slate-500 py-5; }
.detail-table { @apply w-full text-left text-xs; }
.detail-table th { @apply bg-slate-900/30 border-y border-slate-700/40 text-xs uppercase tracking-wider text-slate-500 font-medium px-5 py-3; }
.detail-table td { @apply px-5 py-3.5 border-b border-slate-700/30 text-slate-400; }
.detail-table tbody tr { @apply hover:bg-slate-800/30; }
</style>
