"use server";

import { logAttempt, type AttemptConstructor } from "@/server/db/statistics";

export async function saveAttempt(attempt: AttemptConstructor) {
    return logAttempt(attempt);
}
