import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/db/session";
import {
	getSocialLists,
	searchPlayers,
	type SocialAction,
} from "@/server/db/social";
import { performSocialAction } from "./actions";
import styles from "./friends.module.css";

type Props = {
	searchParams: Promise<{
		q?: string;
		result?: string;
	}>;
};

function ActionButton({
	action,
	targetId,
	label,
	danger = false,
}: {
	action: SocialAction;
	targetId: string;
	label: string;
	danger?: boolean;
}) {
	return (
		<form action={performSocialAction.bind(null, action, targetId)}>
			<button type="submit" className={danger ? styles.danger : undefined}>
				{label}
			</button>
		</form>
	);
}

export default async function FriendsPage({ searchParams }: Props) {
	const user = await getCurrentUser();
	if (!user) {
		redirect("/login");
	}
	const params = await searchParams;
	const query = (params.q ?? "").trim();
	const [lists, results] = await Promise.all([
		getSocialLists(user.id),
		searchPlayers(user.id, query),
	]);
	return (
		<main className={styles.page}>
			<h1>Friends</h1>
			<section className={styles.section}>
				<h2>Find Players</h2>
				<form action="/friends" method="get" className={styles.search}>
					<input
						type="search"
						name="q"
						placeholder="Search usernames"
						defaultValue={query}
						minLength={2}
						maxLength={40}
					/>
					<button type="submit">Search</button>
				</form>
				{query.length >= 2 && results.length === 0 && (
					<p>No matching players found.</p>
				)}
				{results.map((player) => (
					<div className={styles.player} key={player.id}>
						<Link href={`/users/${encodeURIComponent(player.username)}`}>
							{player.username}
						</Link>
						<div className={styles.actions}>
							{player.relationship === "none" && (
								<ActionButton
									action="send"
									targetId={player.id}
									label="Add Friend"
								/>
							)}
							{player.relationship === "incoming" && (
								<ActionButton
									action="accept"
									targetId={player.id}
									label="Accept"
								/>
							)}
							{player.relationship === "outgoing" && (
								<span>Request sent</span>
							)}
							{player.relationship === "friend" && (
								<span>Friends</span>
							)}
							{player.relationship === "self" && (
								<span>You</span>
							)}
						</div>
					</div>
				))}
			</section>
			<section className={styles.section}>
				<h2>Incoming Requests ({lists.incoming.length})</h2>
				{lists.incoming.length === 0 && <p>No incoming requests.</p>}
				{lists.incoming.map((player) => (
					<div className={styles.player} key={player.id}>
						<span>{player.username}</span>
						<div className={styles.actions}>
							<ActionButton
								action="accept"
								targetId={player.id}
								label="Accept"
							/>
							<ActionButton
								action="decline"
								danger
								targetId={player.id}
								label="Decline"
							/>
						</div>
					</div>
				))}
			</section>
			<section className={styles.section}>
				<h2>Outgoing Requests ({lists.outgoing.length})</h2>
				{lists.outgoing.length === 0 && <p>No outgoing requests.</p>}
				{lists.outgoing.map((player) => (
					<div className={styles.player} key={player.id}>
						<span>{player.username}</span>
						<ActionButton
							action="cancel"
							targetId={player.id}
							label="Cancel"
						/>
					</div>
				))}
			</section>
			<section className={styles.section}>
				<h2>My Friends ({lists.friends.length})</h2>
				{lists.friends.length === 0 && <p>No friends yet.</p>}
				{lists.friends.map((player) => (
					<div className={styles.player} key={player.id}>
						<Link href={`/users/${encodeURIComponent(player.username)}`}>
							{player.username}
						</Link>
						<div className={styles.actions}>
							<ActionButton
								action="remove"
								danger
								targetId={player.id}
								label="Remove"
							/>
							<ActionButton
								action="block"
								danger
								targetId={player.id}
								label="Block"
							/>
						</div>
					</div>
				))}
			</section>
			<section className={styles.section}>
				<h2>Blocked Users ({lists.blocked.length})</h2>
				{lists.blocked.length === 0 && <p>No blocked users.</p>}
				{lists.blocked.map((player) => (
					<div className={styles.player} key={player.id}>
						<span>{player.username}</span>
						<ActionButton
							action="unblock"
							targetId={player.id}
							label="Unblock"
						/>
					</div>
				))}
			</section>
			{params.result === "success" && (
				<p role="status">Your changes have been saved.</p>
			)}
			{params.result === "error" && (
				<p role="alert">That action could not be completed.</p>
			)}
		</main>
	);
}