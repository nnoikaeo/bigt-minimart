// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },

  // Modules
  modules: [
    '@nuxtjs/tailwindcss',
    '@pinia/nuxt',
  ],

  // Component Auto-Import Configuration
  components: [
    {
      path: '~/components/ui/button',
      prefix: '',
      pathPrefix: false,
    },
    {
      path: '~/components/ui/form',
      prefix: '',
      pathPrefix: false,
    },
    {
      path: '~/components/ui/feedback',
      prefix: '',
      pathPrefix: false,
    },
    {
      path: '~/components/ui/display',
      prefix: '',
      pathPrefix: false,
    },
    {
      path: '~/components/ui/table',
      prefix: '',
      pathPrefix: false,
    },
    {
      path: '~/components/layout',
      prefix: '',
      pathPrefix: false,
    },
    {
      path: '~/components/shared',
      prefix: '',
      pathPrefix: false,
    },
    {
      path: '~/components',
      prefix: '',
      pathPrefix: true,
    },
  ],

  // TypeScript
  typescript: {
    strict: true,
    typeCheck: false, // Disable for now
  },

  // Pages - Enable auto-routing
  pages: true,

  // Nitro - the server runs as the Cloud Function `nuxtServer` (2nd gen); firebase.json rewrites
  // every Hosting path to it (docs/DEVELOPMENT/PRODUCTION_LAUNCH_PLAN.md, D1 + D3).
  // Option names: nitropack/dist/presets/firebase/types.d.ts. `nuxt dev` is not affected.
  nitro: {
    preset: 'firebase',
    firebase: {
      gen: 2,
      nodeVersion: '20',
      serverFunctionName: 'nuxtServer',
      httpsOptions: { region: 'asia-southeast1' },
    },
    prerender: {
      crawlLinks: false,
      routes: ['/'],
    },
  },

  // Runtime Config - Auto-load from .env files
  runtimeConfig: {
    // The Admin SDK key is read at runtime by server/utils/firebase-admin-options.ts
    // (FIREBASE_SERVICE_ACCOUNT or firebase-service-account.json) — never baked into the build.

    // Public keys (client + server) - Load from environment variables
    public: {
      firebaseApiKey: process.env.FIREBASE_API_KEY || '',
      firebaseAuthDomain: process.env.FIREBASE_AUTH_DOMAIN || '',
      firebaseProjectId: process.env.FIREBASE_PROJECT_ID || '',
      firebaseStorageBucket: process.env.FIREBASE_STORAGE_BUCKET || '',
      firebaseMessagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID || '',
      firebaseAppId: process.env.FIREBASE_APP_ID || '',
    },
  },

  // PostCSS
  postcss: {
    plugins: {
      tailwindcss: {},
      autoprefixer: {},
    },
  },

  // Build
  build: {
    transpile: ['@heroicons/vue'],
  },

  // App Config
  app: {
    head: {
      title: 'BigT Minimart Management System',
      meta: [
        { name: 'description', content: 'ระบบจัดการร้านบิ๊กธี มินิมาร์ท' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { charset: 'utf-8' },
      ],
    },
  },
})
