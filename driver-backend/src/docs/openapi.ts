export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'Ultra Rapido Driver / Captain Backend API',
    version: '2.0.0',
    description:
      'Production-ready Node.js, Express.js, Prisma, PostgreSQL, Socket.IO & Financial Engine APIs aligned with all Driver UI/UX screens.',
  },
  servers: [
    { url: 'http://localhost:4000', description: 'Local Development Server' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
    schemas: {
      ErrorResponse: {
        type: 'object',
        properties: {
          message: { type: 'string' },
          error: {
            type: 'object',
            properties: {
              code: { type: 'string' },
              message: { type: 'string' },
              details: { type: 'object' },
            },
          },
        },
      },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    '/health': {
      get: {
        tags: ['System'],
        security: [],
        summary: 'PostgreSQL and HTTP service health probe',
        responses: { '200': { description: 'Healthy' }, '503': { description: 'Database disconnected' } },
      },
    },
    '/api/driver/auth/register': {
      post: {
        tags: ['Auth'],
        security: [],
        summary: 'Register driver applicant (optional password for 3-step onboarding)',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['firstName', 'lastName', 'dob', 'email', 'phone'],
                properties: {
                  firstName: { type: 'string' },
                  lastName: { type: 'string' },
                  dob: { type: 'string', example: '12/05/1996' },
                  email: { type: 'string', format: 'email' },
                  countryCode: { type: 'string', example: '+91' },
                  phone: { type: 'string', example: '9876543210' },
                  password: { type: 'string', description: 'Optional during 3-step KYC signup' },
                },
              },
            },
          },
        },
        responses: {
          '201': { description: 'Applicant registered and dual SMS + Email signup OTPs issued' },
          '400': { description: 'Validation error (e.g. age < 18)' },
          '409': { description: 'Duplicate phone/email' },
        },
      },
    },
    '/api/driver/auth/send-otp': {
      post: {
        tags: ['Auth'],
        security: [],
        summary: 'Issue or resend 4-digit SMS or Email OTP challenge',
        responses: { '200': { description: 'OTP dispatched' }, '429': { description: 'Resend limit reached' } },
      },
    },
    '/api/driver/auth/resend-otp': {
      post: {
        tags: ['Auth'],
        security: [],
        summary: 'Resend 4-digit SMS or Email OTP challenge',
        responses: { '200': { description: 'OTP re-sent' }, '429': { description: 'Resend limit reached' } },
      },
    },
    '/api/driver/auth/verify-otp': {
      post: {
        tags: ['Auth'],
        security: [],
        summary: 'Verify SMS or Email OTP code and update signup verification state',
        responses: { '200': { description: 'Verified' }, '400': { description: 'Invalid OTP' }, '410': { description: 'Expired' }, '429': { description: 'Locked' } },
      },
    },
    '/api/driver/auth/signup/verify-otp': {
      post: {
        tags: ['Auth'],
        security: [],
        summary: 'Verify mobile and/or email signup OTPs together',
        responses: { '200': { description: 'Signup OTP verification updated' }, '400': { description: 'Invalid OTP' } },
      },
    },
    '/api/driver/auth/firebase/phone/verify': {
      post: {
        tags: ['Auth'],
        security: [],
        summary: 'Verify Captain mobile number via Firebase Phone Auth ID token',
        responses: {
          '200': { description: 'Firebase phone verification synced with Captain account' },
          '400': { description: 'Missing or mismatched verified Firebase phone number' },
          '401': { description: 'Invalid or expired Firebase ID token' },
        },
      },
    },
    '/api/driver/auth/firebase/oauth': {
      post: {
        tags: ['Auth'],
        security: [],
        summary: 'Sign up or sign in Captain via Firebase ID token (Google / Apple / Phone)',
        responses: {
          '200': { description: 'Existing Firebase-linked Captain logged in' },
          '201': { description: 'New Captain created via Firebase OAuth' },
          '401': { description: 'Invalid or expired Firebase ID token' },
        },
      },
    },
    '/api/driver/auth/google': {
      post: {
        tags: ['Auth'],
        security: [],
        summary: 'Sign up or sign in Driver/Captain with Google ID token',
        responses: { '200': { description: 'Existing Google account logged in' }, '201': { description: 'New Google Captain account created' }, '401': { description: 'Invalid Google token' } },
      },
    },
    '/api/driver/auth/apple': {
      post: {
        tags: ['Auth'],
        security: [],
        summary: 'Sign up or sign in Driver/Captain with Apple ID token',
        responses: { '200': { description: 'Existing Apple account logged in' }, '201': { description: 'New Apple Captain account created' }, '401': { description: 'Invalid Apple token' } },
      },
    },
    '/api/driver/auth/oauth': {
      post: {
        tags: ['Auth'],
        security: [],
        summary: 'Unified Google/Apple OAuth sign-up and sign-in',
        responses: { '200': { description: 'Signed in' }, '201': { description: 'Signed up' } },
      },
    },
    '/api/driver/auth/login': {
      post: {
        tags: ['Auth'],
        security: [],
        summary: 'Driver/Admin login returning JWT access + refresh tokens and tracked session (enforces signup OTP verification)',
        responses: {
          '200': { description: 'Authenticated' },
          '401': { description: 'Invalid credentials or password not set' },
          '403': { description: 'SIGNUP_OTP_VERIFICATION_REQUIRED or suspended account' },
        },
      },
    },
    '/api/driver/auth/refresh': {
      post: { tags: ['Auth'], security: [], summary: 'Rotate refresh token and issue new access JWT', responses: { '200': { description: 'Rotated' } } },
    },
    '/api/driver/auth/logout': {
      post: { tags: ['Auth'], summary: 'Revoke current driver session', responses: { '200': { description: 'Logged out' } } },
    },
    '/api/driver/auth/sessions': {
      get: { tags: ['Auth'], summary: 'List active device sessions', responses: { '200': { description: 'Sessions list' } } },
    },
    '/api/driver/auth/forgot-password': {
      post: { tags: ['Auth'], security: [], summary: 'Request password setup/reset OTP', responses: { '200': { description: 'Dispatched' } } },
    },
    '/api/driver/auth/reset-password': {
      post: { tags: ['Auth'], security: [], summary: 'Verify OTP and set new password', responses: { '200': { description: 'Password reset' } } },
    },
    '/api/driver/auth/change-password': {
      post: { tags: ['Auth'], summary: 'Change or set password for authenticated driver', responses: { '200': { description: 'Changed' } } },
    },
    '/api/driver/profile': {
      get: { tags: ['Profile'], summary: 'View full driver profile & completion %', responses: { '200': { description: 'Driver profile' } } },
      put: { tags: ['Profile'], summary: 'Update personal, emergency & address details', responses: { '200': { description: 'Updated profile' } } },
    },
    '/api/driver/profile/photo': {
      post: { tags: ['Profile'], summary: 'Upload driver avatar image', responses: { '201': { description: 'Photo uploaded' } } },
    },
    '/api/driver/id-card': {
      get: { tags: ['Profile'], summary: 'Retrieve Captain ID Card & QR payload', responses: { '200': { description: 'ID card payload' } } },
    },
    '/api/driver/documents': {
      get: { tags: ['Documents'], summary: 'List uploaded KYC documents and expiry states', responses: { '200': { description: 'Documents list' } } },
      post: { tags: ['Documents'], summary: 'Upload KYC document (max 10 MB PDF/image)', responses: { '201': { description: 'Document saved' } } },
    },
    '/api/driver/vehicles': {
      get: { tags: ['Vehicles'], summary: 'List assigned vehicles and service activation flags', responses: { '200': { description: 'Vehicles list' } } },
      post: { tags: ['Vehicles'], summary: 'Add and assign vehicle to authenticated driver', responses: { '201': { description: 'Vehicle created & assigned' } } },
    },
    '/api/driver/availability': {
      get: { tags: ['Availability'], summary: 'Get availability status, hub, GPS, and online duration', responses: { '200': { description: 'Availability state' } } },
      patch: { tags: ['Availability'], summary: 'Go online/offline, switch hub zone, update GPS', responses: { '200': { description: 'Updated availability' } } },
    },
    '/api/driver/dashboard': {
      get: { tags: ['Rides'], summary: 'Aggregated Captain Home Dashboard metrics, pass stats & nearby requests', responses: { '200': { description: 'Dashboard payload' } } },
    },
    '/api/driver/rides/requests': {
      get: { tags: ['Rides'], summary: 'Fetch eligible nearby ride requests', responses: { '200': { description: 'Requests list' } } },
    },
    '/api/driver/rides/{rideId}/accept': {
      post: { tags: ['Rides'], summary: 'Accept ride request (blocks multiple active assignments)', parameters: [{ name: 'rideId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Accepted' }, '409': { description: 'Conflict' } } },
    },
    '/api/driver/rides/{rideId}/verify-otp': {
      post: { tags: ['Rides'], summary: 'Verify 4-digit customer OTP and start trip', parameters: [{ name: 'rideId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Trip started' }, '403': { description: 'Unauthorized rider' }, '422': { description: 'Incorrect OTP' }, '429': { description: 'OTP locked' } } },
    },
    '/api/driver/rides/{rideId}/complete': {
      post: { tags: ['Rides'], summary: 'Complete trip with server fare engine, pass deductions, commission & wallet ledger', parameters: [{ name: 'rideId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Completed & settled' } } },
    },
    '/api/driver/rides/{rideId}/cancel': {
      post: { tags: ['Rides'], summary: 'Cancel trip & credit cancellation protection fee if wait threshold met', parameters: [{ name: 'rideId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Cancelled' } } },
    },
    '/api/driver/location': {
      post: { tags: ['Location'], summary: 'Update driver GPS coordinates & record location history', responses: { '201': { description: 'Location stored' } } },
    },
    '/api/driver/passes': {
      get: { tags: ['Passes'], summary: 'List Route & Distance passes visible for driver fulfillment', responses: { '200': { description: 'Passes list' } } },
    },
    '/api/driver/passes/available': {
      get: { tags: ['Passes'], summary: 'List open available customer pass offers', responses: { '200': { description: 'Available passes' } } },
    },
    '/api/driver/passes/accepted': {
      get: { tags: ['Passes'], summary: 'List driver-accepted pass assignments', responses: { '200': { description: 'Accepted passes' } } },
    },
    '/api/driver/passes/{passId}/accept': {
      post: { tags: ['Passes'], summary: 'Accept customer pass assignment with eligibility & duplicate guard', parameters: [{ name: 'passId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Accepted' }, '409': { description: 'Duplicate or invalid pass' } } },
    },
    '/api/driver/passes/{passId}/reassignment': {
      post: { tags: ['Passes'], summary: 'Reassign unavailable pass ride to colleague or dispatcher & invalidate old OTP', parameters: [{ name: 'passId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Reassigned' } } },
    },
    '/api/driver/earnings': {
      get: { tags: ['Finance'], summary: 'Lifetime driver earnings breakdown', responses: { '200': { description: 'Earnings summary' } } },
    },
    '/api/driver/earnings/daily': {
      get: { tags: ['Finance'], summary: 'Daily driver earnings breakdown', responses: { '200': { description: 'Daily summary' } } },
    },
    '/api/driver/earnings/weekly': {
      get: { tags: ['Finance'], summary: 'Weekly driver earnings breakdown', responses: { '200': { description: 'Weekly summary' } } },
    },
    '/api/driver/earnings/monthly': {
      get: { tags: ['Finance'], summary: 'Monthly driver earnings breakdown', responses: { '200': { description: 'Monthly summary' } } },
    },
    '/api/driver/wallet': {
      get: { tags: ['Finance'], summary: 'Wallet balance, pending clearing & linked payout accounts', responses: { '200': { description: 'Wallet summary' } } },
    },
    '/api/driver/wallet/transactions': {
      get: { tags: ['Finance'], summary: 'Paginated wallet transaction history', responses: { '200': { description: 'Transactions list' } } },
    },
    '/api/driver/payouts': {
      post: { tags: ['Finance'], summary: 'Request idempotent payout (min ₹100, pending until settlement)', responses: { '201': { description: 'Payout requested' } } },
      get: { tags: ['Finance'], summary: 'List payout request history', responses: { '200': { description: 'Payouts list' } } },
    },
    '/api/driver/passes/payments': {
      get: { tags: ['Finance'], summary: 'List driver pass & access pass payment records', responses: { '200': { description: 'Pass payments' } } },
    },
    '/api/driver/financial-summary': {
      get: { tags: ['Finance'], summary: 'Consolidated financial metrics across periods, wallet & payouts', responses: { '200': { description: 'Financial summary' } } },
    },
    '/api/driver/rate-card': {
      get: { tags: ['Finance'], summary: 'Database-backed configurable rate cards across all 6 vehicle categories', responses: { '200': { description: 'Rate cards' } } },
    },
    '/api/driver/incentives/access-pass/activate': {
      post: { tags: ['Finance'], summary: 'Activate configurable ₹0 Commission Access Pass (₹29 default)', responses: { '201': { description: 'Access pass activated' } } },
    },
    '/api/driver/notifications': {
      get: { tags: ['Notifications'], summary: 'Paginated driver notifications feed with unread count', responses: { '200': { description: 'Notifications list' } } },
    },
    '/api/driver/ratings': {
      get: { tags: ['Ratings'], summary: 'Customer ratings & feedback summary', responses: { '200': { description: 'Ratings summary' } } },
    },
    '/api/driver/support/tickets': {
      get: { tags: ['Support'], summary: 'List driver support tickets & responses', responses: { '200': { description: 'Tickets list' } } },
      post: { tags: ['Support'], summary: 'Create support ticket with optional file upload', responses: { '201': { description: 'Ticket created' } } },
    },
    '/api/admin/drivers/{driverId}/verify': {
      patch: { tags: ['Admin'], summary: 'Admin approve/reject/suspend driver KYC account', parameters: [{ name: 'driverId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Updated driver status' } } },
    },
    '/api/admin/payouts/{payoutId}/process': {
      post: { tags: ['Admin'], summary: 'Admin settle, fail, or reject a pending payout request', parameters: [{ name: 'payoutId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Payout processed' } } },
    },
    '/api/admin/pricing-configs/{vehicleCategory}': {
      put: { tags: ['Admin'], summary: 'Admin update DB commercial pricing configuration', parameters: [{ name: 'vehicleCategory', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Pricing updated' } } },
    },
  },
} as const;
