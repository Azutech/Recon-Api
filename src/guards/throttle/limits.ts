import { Throttle } from '@nestjs/throttler';

const perMinute = (limit: number) =>
  Throttle({ default: { limit, ttl: 60_000 } });

/** Per-visitor limits for public routes that guess-and-check attacks would target. */
export const THROTTLE = {
  /** Sign-in, email codes, reset links, invites: slows password and code guessing. */
  auth: perMinute(10),
  /** Routes that send an email: keeps the mail provider from being used for spam. */
  sendsEmail: perMinute(5),
  /** Signup's "is this taken?" lookups, called as the user types. */
  lookup: perMinute(30),
  /** Creating a workspace. */
  signup: perMinute(5),
  /** Public certificate upload during signup. */
  upload: perMinute(20),
};
