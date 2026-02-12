import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';

const isProtectedRoute = createRouteMatcher(['/app(.*)', '/api/internal(.*)']);

export default clerkMiddleware(async (auth, request) => {
  if (process.env.E2E_TEST_MODE === '1') {
    return;
  }

  if (isProtectedRoute(request)) {
    await auth.protect();
  }
});

export const config = {
  matcher: ['/((?!_next|.*\\..*).*)', '/']
};
