import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/server/db/session";
import { getPublicPlayerByUsername } from "@/server/db/social";
import { performSocialAction } from "@/app/friends/actions";
import styles from "./users.module.css";

type Props = {
	params: Promise<{
		username: string;
	}>;
};

export default async function PublicUserPage({ params }: Props) {
	const currentUser = await getCurrentUser();

	if (!currentUser) {
		redirect("/login");
	}

	const { username } = await params;

	const player = await getPublicPlayerByUsername(
		currentUser.id,
		username
	);

	if (!player) {
		notFound();
	}

	return (
		<main className={styles.page}>
			<Link href="/friends">Back to Friends</Link>

			<h1>{player.username}</h1>

			<section className={styles.section}>
				<h2>Player Statistics</h2>
				<p>Daily streak: {player.streak}</p>
				<p>Level: Coming soon</p>
				<p>Songs completed: Coming soon</p>
			</section>

			<section className={styles.section}>
				<h2>Friendship</h2>

				<p>Status: {player.relationship}</p>

				{player.relationship === "none" && (
					<form action={performSocialAction.bind(null, "send", player.id)}>
						<button type="submit">Send Friend Request</button>
					</form>
				)}

				{player.relationship === "incoming" && (
					<form action={performSocialAction.bind(null, "accept", player.id)}>
						<button type="submit">Accept Friend Request</button>
					</form>
				)}

				{player.relationship === "outgoing" && (
					<form action={performSocialAction.bind(null, "cancel", player.id)}>
						<button type="submit">Cancel Request</button>
					</form>
				)}

				{player.relationship === "friend" && (
					<form action={performSocialAction.bind(null, "remove", player.id)}>
						<button type="submit" className={styles.danger}>Remove Friend</button>
					</form>
				)}

				{player.relationship !== "self" && (
					<form action={performSocialAction.bind(null, "block", player.id)}>
						<button type="submit" className={styles.danger}>Block User</button>
					</form>
				)}
			</section>
		</main>
	);
}