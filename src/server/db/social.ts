import { pool } from "@/server/db";
import type { PoolClient } from "pg";

export type SocialAction = 
    | "send"
    | "accept"
    | "decline"
    | "cancel"
    | "remove"
    | "block"
    | "unblock";

export type PublicPlayer = {
    id: string;
    username: string;
    streak: number;
    relationship: "self" | "friend" | "incoming" | "outgoing" | "none";
};

export type SocialEntry = {
    id: string;
    username: string;
};

export type SocialLists = {
    friends: SocialEntry[];
    incoming: SocialEntry[];
    outgoing: SocialEntry[];
    blocked: SocialEntry[];
};

async function withTransaction<T>(
    operation: (client: PoolClient) => Promise<T>
): Promise<T> {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const result = await operation(client);
        await client.query("COMMIT");
        return result;
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release()
    }
}

async function lockUserPair(
    client: PoolClient,
    actorId: string,
    targetId: string
): Promise<void> {
    if (actorId === targetId) {
        throw new Error("You cannot perform this action on yourself.");
    }
    const result = await client.query(
        'SELECT id FROM Users WHERE id IN ($1, $2) ORDER BY id FOR UPDATE',
        [actorId, targetId]
    );
    if (result.rowCount !== 2) {
        throw new Error("User not found.");
    }
}

export async function updateSocialRelationship(
    actorId: string,
    targetId: string,
    action: SocialAction
): Promise<void> {
    const validActions: SocialAction[] = [
        "send", "accept", "decline", "cancel", "remove", "block", "unblock"
    ];
    if (!validActions.includes(action)) {
        throw new Error("Invalid action.");
    }
    await withTransaction(async (client) => {
        await lockUserPair(client, actorId, targetId);
        const targetResult = await client.query<{
            ban_expires: Date | null;
        }>(
            'SELEcT ban_expires FROM Users WHERE id = $1',
            [targetId]
        );
        const targetBan = targetResult.rows[0]?.ban_expires;
        if (
            (action === "send" || action === "accept") &&
            targetBan &&
            targetBan.getTime() > Date.now()
        ) {
            throw new Error("This user cannot receive friend requests.");
        }
        const blocked = await client.query(
            'SELECT 1 FROM UserBlocks WHERE (blocker_id = $1 AND blocked_id = $2) OR (blocker_id = $2 AND blocked_id = $1) LIMIT 1',
            [actorId, targetId]
        );
        if(action === "unblock") {
            await client.query(
                'DELETE FROM UserBlocks WHERE blocker_id = $1 AND blocked_id = $2',
                [actorId, targetId]
            );
            return;
        }
        if (action === "block") {
            await client.query(
                'DELETE FROM Friendships WHERE user_a_id = LEAST($1::uuid, $2::uuid) AND user_b_id = GREATEST($1::uuid, $2::uuid)',
                [actorId, targetId]
            );
            await client.query(
                "DELETE FROM FriendRequests WHERE status = 'pending' AND ((sender_id = $1 AND receiver_id = $2) OR (sender_id = $2 AND receiver_id = $1))",
                [actorId, targetId]
            );
            await client.query(
                'INSERT INTO UserBlocks (blocker_id, blocked_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
                [actorId, targetId]
            );
            return;
        }
        if (blocked.rowCount) {
            throw new Error("This interaction is unavailable.");
        }
        if (action === "send") {
            const existingFriendship = await client.query(
                'SELECT 1 FROM Friendships WHERE user_a_id = LEAST($1::uuid, $2::uuid) AND user_b_id = GREATEST($1::uuid, $2::uuid)',
                [actorId, targetId]
            );
            if (existingFriendship.rowCount) {
                throw new Error("You are already friends.");
            }
            const pending = await client.query(
                "SELECT 1 FROM FriendRequests WHERE status = 'pending' AND ((sender_id = $1 AND receiver_id = $2) OR (sender_id = $2 AND receiver_id = $1))",
                [actorId, targetId]
            );
            if (pending.rowCount) {
                throw new Error("A friend request already exists.");
            }
            await client.query(
                'INSERT INTO FriendRequests (sender_id, receiver_id) VALUES ($1, $2)',
                [actorId, targetId]
            );
            return;
        }
        if (action === "remove") {
            await client.query(
                'DELETE FROM Friendships WHERE user_a_id = LEAST($1::uuid, $2::uuid) AND user_b_id = GREATEST($1::uuid, $2::uuid)',
                [actorId, targetId]
            );
            return;
        }
        const newStatus = {
            accept: "accepted",
            decline: "declined",
            cancel: "canceled",
        } as const;
        const status = newStatus[action];
        const result = await client.query(
            "UPDATE FriendRequests SET status = $3, updated_at = now() WHERE status = 'pending' AND sender_id = $1 AND receiver_id = $2 RETURNING id",
            action === "cancel" ? [actorId, targetId, status] : [targetId, actorId, status]
        );
        if (!result.rowCount) {
            throw new Error("No matching pending request exists.");
        }
        if (action === "accept") {
            await client.query(
                'INSERT INTO Friendships (user_a_id, user_b_id) VALUES (LEAST($1::uuid, $2::uuid), GREATEST($1::uuid, $2::uuid)) ON CONFLICT DO NOTHING',
                [actorId, targetId]
            );
        }
    });
}

export async function searchPlayers(
    currentUserId: string,
    search: string
): Promise<PublicPlayer[]> {
    const term = search.trim();
    if (term.length < 2 || term.length > 40) {
        return [];
    }
    const result = await pool.query<PublicPlayer>(
		`SELECT
			u.id,
			u.username,
			u.streak_count AS "streak",
			CASE
				WHEN u.id = $1::uuid THEN 'self'
				WHEN f.user_a_id IS NOT NULL THEN 'friend'
				WHEN incoming.id IS NOT NULL THEN 'incoming'
				WHEN outgoing.id IS NOT NULL THEN 'outgoing'
				ELSE 'none'
			END AS relationship
		FROM Users u
		LEFT JOIN Friendships f
			ON f.user_a_id = LEAST(u.id, $1::uuid)
			AND f.user_b_id = GREATEST(u.id, $1::uuid)
		LEFT JOIN FriendRequests incoming
			ON incoming.sender_id = u.id
			AND incoming.receiver_id = $1
			AND incoming.status = 'pending'
		LEFT JOIN FriendRequests outgoing
			ON outgoing.sender_id = $1
			AND outgoing.receiver_id = u.id
			AND outgoing.status = 'pending'
		WHERE STRPOS(LOWER(u.username), LOWER($2)) > 0
			AND (u.ban_expires IS NULL OR u.ban_expires <= now())
			AND NOT EXISTS (
				SELECT 1 FROM UserBlocks b
				WHERE (b.blocker_id = $1 AND b.blocked_id = u.id)
					OR (b.blocker_id = u.id AND b.blocked_id = $1)
			)
		ORDER BY LOWER(u.username), u.id
		LIMIT 20`,
        [currentUserId, term]
    );
    return result.rows;
}

export async function getPublicPlayerByUsername(
	currentUserId: string,
	username: string
): Promise<PublicPlayer | null> {
	const result = await pool.query<PublicPlayer>(
		`SELECT
			u.id,
			u.username,
			u.streak_count AS "streak",
			CASE
				WHEN u.id = $1::uuid THEN 'self'
				WHEN f.user_a_id IS NOT NULL THEN 'friend'
				WHEN incoming.id IS NOT NULL THEN 'incoming'
				WHEN outgoing.id IS NOT NULL THEN 'outgoing'
				ELSE 'none'
			END AS relationship
		FROM Users u
		LEFT JOIN Friendships f
			ON f.user_a_id = LEAST(u.id, $1::uuid)
			AND f.user_b_id = GREATEST(u.id, $1::uuid)
		LEFT JOIN FriendRequests incoming
			ON incoming.sender_id = u.id
			AND incoming.receiver_id = $1
			AND incoming.status = 'pending'
		LEFT JOIN FriendRequests outgoing
			ON outgoing.sender_id = $1
			AND outgoing.receiver_id = u.id
			AND outgoing.status = 'pending'
		WHERE u.username = $2
			AND (u.ban_expires IS NULL OR u.ban_expires <= now())
			AND NOT EXISTS (
				SELECT 1 FROM UserBlocks b
				WHERE (b.blocker_id = $1 AND b.blocked_id = u.id)
					OR (b.blocker_id = u.id AND b.blocked_id = $1)
			)
		LIMIT 1`,
		[currentUserId, username]
	);

	return result.rows[0] ?? null;
}

export async function getSocialLists(
    userId: string
): Promise<SocialLists> {
    const [friends, incoming, outgoing, blocked] = 
    await Promise.all([
        pool.query<SocialEntry>(
            'SELECT u.id, u.username FROM Friendships f JOIN Users u ON u.id = CASE WHEN f.user_a_id = $1 THEN f.user_b_id ELSE f.user_a_id END WHERE f.user_a_id = $1 OR f.user_b_id = $1 ORDER BY LOWER(u.username)',
            [userId]
        ),
        pool.query<SocialEntry>(
            "SELECT u.id, u.username FROM FriendRequests r JOIN Users u ON u.id = r.sender_id WHERE r.receiver_id = $1 AND r.status = 'pending' ORDER BY r.created_at DESC",
            [userId]
        ),
        pool.query<SocialEntry>(
            "SELECT u.id, u.username FROM FriendRequests r JOIN Users u ON u.id = r.receiver_id WHERE r.sender_id = $1 AND r.status = 'pending' ORDER BY r.created_at DESC",
            [userId]
        ),
        pool.query<SocialEntry>(
            'SELECT u.id, u.username FROM UserBlocks b JOIN Users u ON u.id = b.blocked_id WHERE b.blocker_id = $1 ORDER BY LOWER(u.username)',
            [userId]
        ),
    ]);
    return {
        friends: friends.rows,
        incoming: incoming.rows,
        outgoing: outgoing.rows,
        blocked: blocked.rows,
    };
}