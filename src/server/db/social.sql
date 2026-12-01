CREATE TABLE IF NOT EXISTS FriendRequests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sender_id UUID NOT NULL
        REFERENCES Users(id) ON DELETE CASCADE,
    receiver_id UUID NOT NULL
        REFERENCES Users(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'accepted', 'declined', 'canceled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (sender_id <> receiver_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS
    friend_requests_pending
ON FriendRequests (
    LEAST(sender_id, receiver_id),
    GREATEST(sender_id, receiver_id)
)
WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS friend_requests_receiver
ON FriendRequests (receiver_id, created_at DESC)
WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS friend_requests_sender
ON FriendRequests (sender_id, created_at DESC)
WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS Friendships (
    user_a_id UUID NOT NULL
        REFERENCES Users(id) ON DELETE CASCADE,
    user_b_id UUID NOT NULL
        REFERENCES Users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_a_id, user_b_id),
    CHECK (user_a_id < user_b_id)
);

CREATE INDEX IF NOT EXISTS friendships_user_b
ON Friendships (user_b_id);

CREATE TABLE IF NOT EXISTS UserBlocks (
    blocker_id UUID NOT NULL
        REFERENCES Users(id) ON DELETE CASCADE,
    blocked_id UUID NOT NULL
        REFERENCES Users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (blocker_id, blocked_id),
    CHECK (blocker_id <> blocked_id)
);

CREATE INDEX IF NOT EXISTS user_blocks_blocked
ON UserBlocks (blocked_id);