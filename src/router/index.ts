import { createRouter, createWebHistory } from 'vue-router'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      redirect: '/dashboard',
      component: () => import('@/components/layout/AppLayout.vue'),
      children: [
        { path: 'reports/:slug?', name: 'reports', component: () => import('@/views/ReportsView.vue'), meta: { title: 'Reports' } },
        {
          path: 'dashboard',
          name: 'dashboard',
          component: () => import('@/views/DashboardView.vue'),
          meta: { title: 'Dashboard' },
        },
        {
          path: 'identities',
          name: 'identities',
          component: () => import('@/views/IdentitiesView.vue'),
          meta: { title: 'Identities' },
        },
        // Legacy per-identity detail URL. Kind-aware: person vs workload.
        {
          path: 'identities/:kind(person|workload)/:id',
          name: 'identity-detail',
          redirect: to => ({ name: 'entity-detail', params: { entityKind: 'personas', entityId: String(to.params.id) } }),
          meta: { title: 'Identity Details' },
        },
        // Rules are configuration, not inventory objects: they have their own page.
        {
          path: 'entities/:entityKind(rules)/:entityId',
          name: 'rule-detail',
          component: () => import('@/views/RuleDetailView.vue'),
          meta: { title: 'Risk rule' },
        },
        {
          path: 'entities/:entityKind/:entityId',
          name: 'entity-detail',
          component: () => import('@/views/EntityDetailView.vue'),
          meta: { title: 'Entity details' },
        },
        // Inventory — browse the native per-platform objects (apps, service
        // principals, users, groups, permissions, credentials).
        {
          path: 'inventory',
          component: () => import('@/views/inventory/InventoryLayout.vue'),
          children: [
            // InventoryLayout opens the first platform type with data.
            { path: '', component: { render: () => null } },
            { path: 'devops', component: () => import('@/views/inventory/DevOpsView.vue'), meta: { title: 'Azure DevOps' } },
            { path: 'azure', component: () => import('@/views/inventory/AzureView.vue'), meta: { title: 'Microsoft Azure' } },
            { path: 'directory', component: () => import('@/views/inventory/DirectoryView.vue'), meta: { title: 'Active Directory' } },
            { path: 'aws', component: () => import('@/views/inventory/AwsView.vue'), meta: { title: 'Amazon Web Services' } },
            { path: 'entra', name: 'inventory-entra', component: () => import('@/views/inventory/EntraOverview.vue'), meta: { title: 'Microsoft Entra ID' } },
            { path: 'apps', name: 'inventory-apps', component: () => import('@/views/inventory/AppsView.vue'), meta: { title: 'App Registrations' } },
            { path: 'service-principals', name: 'inventory-service-principals', component: () => import('@/views/inventory/ServicePrincipalsView.vue'), meta: { title: 'Service Principals' } },
            { path: 'users', name: 'inventory-users', component: () => import('@/views/inventory/UsersView.vue'), meta: { title: 'Users' } },
            { path: 'groups', name: 'inventory-groups', component: () => import('@/views/inventory/GroupsView.vue'), meta: { title: 'Groups' } },
            { path: 'permissions', name: 'inventory-permissions', component: () => import('@/views/inventory/PermissionsView.vue'), meta: { title: 'Permissions' } },
            { path: 'credentials', name: 'inventory-credentials', component: () => import('@/views/inventory/CredentialsInventoryView.vue'), meta: { title: 'Credentials' } },
          ],
        },
        {
          path: 'explore',
          name: 'explore',
          component: () => import('@/views/ExploreView.vue'),
          meta: { title: 'Explore' },
        },
        {
          path: 'workbench',
          name: 'workbench',
          component: () => import('@/views/WorkbenchView.vue'),
          meta: { title: 'Workbench' },
        },
        { path: 'docs/platforms/:type?', name: 'platform-docs', component: () => import('@/views/PlatformDocsView.vue'), meta: { title: 'Platform documentation' } },
        {
          path: 'settings',
          component: () => import('@/views/settings/SettingsLayout.vue'),
          children: [
            { path: '', redirect: { name: 'settings-platforms' } },
            { path: 'ai-features', redirect: { name: 'settings-askai' } },
            { path: 'askai', name: 'settings-askai', component: () => import('@/views/settings/AskAIView.vue'), meta: { title: 'AskAI' } },
            { path: 'access', component: () => import('@/views/settings/AccessView.vue'), meta: { title: 'Access Control' } },
            {
              path: 'platforms',
              name: 'settings-platforms',
              component: () => import('@/views/PlatformsView.vue'),
              meta: { title: 'Platforms' },
            },
            {
              path: 'credentials',
              name: 'settings-credentials',
              component: () => import('@/views/settings/CredentialsView.vue'),
              meta: { title: 'Credentials' },
            },
            {
              path: 'tasks',
              name: 'settings-tasks',
              component: () => import('@/views/settings/TasksView.vue'),
              meta: { title: 'Tasks' },
            },
            {
              path: 'workers',
              name: 'settings-workers',
              component: () => import('@/views/settings/WorkersView.vue'),
              meta: { title: 'Workers' },
            },
            {
              path: 'tags',
              name: 'settings-tags',
              component: () => import('@/views/settings/TagsView.vue'),
              meta: { title: 'Tags' },
            },
            {
              path: 'risk-rules',
              name: 'settings-risk-rules',
              component: () => import('@/views/settings/RiskRulesView.vue'),
              meta: { title: 'Risk Rules' },
            },
          ],
        },
      ],
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('@/views/NotFoundView.vue'),
      meta: { title: 'Page not found' },
    },
  ],
})

router.afterEach((to) => {
  const title = to.meta?.title as string | undefined
  document.title = title ? `${title} — Unhiro` : 'Unhiro'
})

export default router
