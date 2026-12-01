"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/server/db/session";
import {
    updateSocialRelationship,
    type SocialAction,
} from "@/server/db/social";

export async function performSocialAction(
    action: SocialAction,
    targetId: string
): Promise<void> {
    const user = await getCurrentUser();
    if (!user) {
        redirect("/login");
    }
    let outcome = "success";
    try {
        await updateSocialRelationship(user.id, targetId, action);
    } catch (error) {
        console.error("Social action failed:", error);
        outcome = "error";
    }
    revalidatePath("/friends");
    revalidatePath("/users/[username]", "page");
    redirect(`/friends?result=${outcome}`);
}