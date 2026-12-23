export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'Ultra Rapido Unified Backend API',
    version: '3.0.0',
    description:
      'Unified production backend (Customer + Driver/Captain + Financial Engine + Passes + Admin + Socket.IO) backed by a single ultra_rapido PostgreSQL database.',
  },
  servers: [
    { url: 'http://localhost:4000', description: 'Local Unified Development Server' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    '/health': {
      get: {
        tags: ['System'],
        security: [],
        summary: 'Single PostgreSQL (ultra_rapido) and HTTP health probe',
        responses: { '200': { description: 'Healthy' }, '503': { description: 'Database disconnected' } },
      },
    },
    '/api/v1/auth/register': {
      post: { tags: ['Customer Auth'], security: [], summary: 'Register customer account (phone or email + OTP)', responses: { '201': { description: 'Registered' } } },
    },
    '/api/v1/auth/login': {
      post: { tags: ['Customer Auth'], security: [], summary: 'Login customer with phone/email + password or verified phone', responses: { '200': { description: 'Authenticated' } } },
    },
    '/api/v1/auth/otp/send': {
      post: { tags: ['Customer Auth'], security: [], summary: 'Send SMS or Email OTP', responses: { '200': { description: 'Sent' } } },
    },
    '/api/v1/auth/otp/verify': {
      post: { tags: ['Customer Auth'], security: [], summary: 'Verify 4-digit OTP and issue session JWTs', responses: { '200': { description: 'Verified' } } },
    },
    '/api/v1/auth/google': {
      post: { tags: ['Customer Auth'], security: [], summary: 'Google OAuth sign-in / sign-up', responses: { '200': { description: 'Authenticated' } } },
    },
    '/api/v1/auth/apple': {
      post: { tags: ['Customer Auth'], security: [], summary: 'Apple Sign-In authentication', responses: { '200': { description: 'Authenticated' } } },
    },
    '/api/v1/auth/firebase/oauth': {
      post: { tags: ['Customer Auth'], security: [], summary: 'Firebase OAuth sign-in / sign-up', responses: { '200': { description: 'Authenticated' } } },
    },
    '/api/v1/users/me': {
      get: { tags: ['Customer Profile'], summary: 'Get authenticated customer profile & stats', responses: { '200': { description: 'Profile' } } },
      patch: { tags: ['Customer Profile'], summary: 'Update customer profile', responses: { '200': { description: 'Updated' } } },
    },
    '/api/v1/places/saved': {
      get: { tags: ['Customer Places'], summary: 'List customer saved places', responses: { '200': { description: 'Places' } } },
      post: { tags: ['Customer Places'], summary: 'Create saved place', responses: { '201': { description: 'Created' } } },
    },
    '/api/v1/rides/quotes': {
      post: { tags: ['Customer Rides'], security: [], summary: 'Compute vehicle fare quotes using pricing_configs', responses: { '200': { description: 'Quotes' } } },
    },
    '/api/v1/rides/book': {
      post: { tags: ['Customer Rides'], summary: 'Book standard/pass ride and dispatch to online Captains via Socket.IO', responses: { '201': { description: 'Ride created' } } },
    },
    '/api/v1/rides/{rideId}/otp': {
      get: { tags: ['Customer Rides'], summary: 'Decrypt & return active boarding 4-digit OTP for ride', parameters: [{ name: 'rideId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'OTP payload' } } },
    },
    '/api/v1/rides/{rideId}/complete': {
      post: { tags: ['Customer Rides'], summary: 'Complete trip & process idempotent pass/wallet settlement', parameters: [{ name: 'rideId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Completed' } } },
    },
    '/api/v1/passes/plans': {
      get: { tags: ['Customer Passes'], security: [], summary: 'List Route & Distance pass plans', responses: { '200': { description: 'Pass plans' } } },
    },
    '/api/v1/passes/route/purchase': {
      post: { tags: ['Customer Passes'], summary: 'Purchase Route Pass', responses: { '201': { description: 'Purchased' } } },
    },
    '/api/v1/passes/distance/purchase': {
      post: { tags: ['Customer Passes'], summary: 'Purchase Distance Pass', responses: { '201': { description: 'Purchased' } } },
    },
    '/api/v1/wallet': {
      get: { tags: ['Customer Wallet'], summary: 'Get customer wallet balance & payment methods', responses: { '200': { description: 'Wallet' } } },
    },
    '/api/v1/safety/sos': {
      post: { tags: ['Customer Safety'], summary: 'Trigger SOS emergency alert', responses: { '201': { description: 'Alert triggered' } } },
    },
    '/api/v1/support/tickets': {
      get: { tags: ['Customer Support'], summary: 'List customer support tickets', responses: { '200': { description: 'Tickets' } } },
      post: { tags: ['Customer Support'], summary: 'Create customer support ticket', responses: { '201': { description: 'Created' } } },
    },
    '/api/driver/auth/register': {
      post: { tags: ['Driver Auth'], security: [], summary: 'Register Captain (18+ DOB check, optional password, dual OTP)', responses: { '201': { description: 'Registered' } } },
    },
    '/api/driver/auth/login': {
      post: { tags: ['Driver Auth'], security: [], summary: 'Captain/Admin login returning JWT + session tracking', responses: { '200': { description: 'Authenticated' } } },
    },
    '/api/driver/profile': {
      get: { tags: ['Driver Profile'], summary: 'View full Captain profile & completion %', responses: { '200': { description: 'Profile' } } },
      put: { tags: ['Driver Profile'], summary: 'Update Captain personal & emergency details', responses: { '200': { description: 'Updated' } } },
    },
    '/api/driver/documents': {
      get: { tags: ['Driver KYC'], summary: 'List uploaded KYC documents', responses: { '200': { description: 'Documents' } } },
      post: { tags: ['Driver KYC'], summary: 'Upload KYC document (up to 10 MB)', responses: { '201': { description: 'Uploaded' } } },
    },
    '/api/driver/vehicles': {
      get: { tags: ['Driver Vehicles'], summary: 'List Captain vehicles & services', responses: { '200': { description: 'Vehicles' } } },
      post: { tags: ['Driver Vehicles'], summary: 'Register & assign vehicle', responses: { '201': { description: 'Created' } } },
    },
    '/api/driver/availability': {
      get: { tags: ['Driver Availability'], summary: 'Get Captain online/zone status', responses: { '200': { description: 'Availability' } } },
      patch: { tags: ['Driver Availability'], summary: 'Toggle online/offline and hub zone', responses: { '200': { description: 'Updated' } } },
    },
    '/api/driver/dashboard': {
      get: { tags: ['Driver Rides'], summary: 'Aggregated Captain dashboard & nearby requests', responses: { '200': { description: 'Dashboard' } } },
    },
    '/api/driver/rides/requests': {
      get: { tags: ['Driver Rides'], summary: 'Fetch eligible open ride requests from unified rides table', responses: { '200': { description: 'Requests' } } },
    },
    '/api/driver/rides/{rideId}/accept': {
      post: { tags: ['Driver Rides'], summary: 'Accept ride request atomically', parameters: [{ name: 'rideId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Accepted' } } },
    },
    '/api/driver/rides/{rideId}/verify-otp': {
      post: { tags: ['Driver Rides'], summary: 'Verify 4-digit customer boarding OTP & start trip', parameters: [{ name: 'rideId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Started' } } },
    },
    '/api/driver/rides/{rideId}/complete': {
      post: { tags: ['Driver Rides'], summary: 'Complete trip via Decimal fare engine & ledger settlement', parameters: [{ name: 'rideId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Completed' } } },
    },
    '/api/driver/passes': {
      get: { tags: ['Driver Passes'], summary: 'List Route & Distance passes available for Captain fulfillment', responses: { '200': { description: 'Passes' } } },
    },
    '/api/driver/earnings': {
      get: { tags: ['Driver Finance'], summary: 'Lifetime & breakdown driver earnings', responses: { '200': { description: 'Earnings' } } },
    },
    '/api/driver/wallet': {
      get: { tags: ['Driver Finance'], summary: 'Captain wallet balance & linked payout accounts', responses: { '200': { description: 'Wallet' } } },
    },
    '/api/driver/payouts': {
      get: { tags: ['Driver Finance'], summary: 'Payout request history', responses: { '200': { description: 'Payouts' } } },
      post: { tags: ['Driver Finance'], summary: 'Request idempotent payout (min ₹100)', responses: { '201': { description: 'Requested' } } },
    },
    '/api/admin/drivers/{driverId}/verify': {
      patch: { tags: ['Admin'], summary: 'Admin approve/reject/suspend Captain KYC', parameters: [{ name: 'driverId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Updated' } } },
    },
    '/api/admin/payouts/{payoutId}/process': {
      post: { tags: ['Admin'], summary: 'Admin settle or fail pending payout', parameters: [{ name: 'payoutId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Processed' } } },
    },
    '/api/admin/pricing-configs/{vehicleCategory}': {
      put: { tags: ['Admin'], summary: 'Admin update DB commercial pricing config', parameters: [{ name: 'vehicleCategory', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Updated' } } },
    },
  },
} as const;
