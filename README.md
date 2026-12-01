# Piano Party

Learn piano with gamified sheet-music playing on the web.

Piano Party is a Next.js based webapp that gamifies learning sheet music by allowing users to play music on their keyboard with feedback on their performance.

## Features

- 200+ Songs: Choose from several different options to learn music across various genres and difficulties.
- Receive Feedback: Following a song session, receive immediate feedback on details of a performance, like missed notes and timing.
- Track Progress: Progress is saved and tracked between sessions so users can observe changes and improvements in their playing.

## Getting Started
### Dependencies
First, install dependencies.
```bash
npm install
```
### Docker
The database and web app can both be started with the provided docker compose command. The app image installs LilyPond, so no local LilyPond install is needed.

First, open docker desktop.

The docker container uses .env.local for the host username, port, password, and database.

Use the provided credentials or update the docker compose command and .env.local with your own.

```bash
mv .env.local.EXAMPLE .env.local
```
```bash
docker compose up -d --build
```
The website will be viewable at [http://localhost:3000/](http://localhost:3000/).
### Testing
First, make sure the database is set up and running either locally or in the docker containter.
Next, make sure to provide .env.test at the project root (can be the same as .env.local) so jest knows what db to access.
```bash
cp .env.local.EXAMPLE .env.test
```
Finally, run the testing suite using npm.
```bash
npm test
```
### Manual Installation
#### Setting up the database on your machine.
Install PostgreSQL
```bash
sudo apt update
sudo apt install postgresql
sudo service postgresql start
```
The last line must be re-run each time you restart your session.

#### Create the database
```bash
sudo -u postgres psql
```
```sql
ALTER USER postgres PASSWORD 'password';
CREATE DATABASE ppdb;
\q
```
You can use any password or database name you want, but they must match with the next step

Set the connection string by creating a file named `.env.local` in the project root (it is gitignored, do not commit it):
eg.
```
DATABASE_URL=postgres://postgres:password@localhost:5432/ppdb
```
Format: `postgres://USER:PASSWORD@HOST:PORT/DATABASE`

### Create tables and load test data
```bash
npm run db:reset
```
This will wipe the current database and rebuild from `server/db/schema.sql`, then load test data from `server/db/seed.sql`

## Adding new songs
### 1. Add the song file
Place the LilyPond file under `data/filtered_songs_ly/`, following the existing layout:
```
data/filtered_songs_ly/<Composer>/<piece>/<piece>.ly
```
A song is only added to the database if its file:
- has a `title`
- has a numeric tempo, e.g. `\tempo 4 = 100`
- has a time signature, e.g. `\time 3/4`
- has no `\include` lines
- lists `Piano` as the instrument, if it lists one

Rejected files are logged to `data/bad-songs.txt`.

### 2. Regenerate the song seed data
Run this from `src/scripts/` (the script writes `bad-songs.txt` using a relative path):
```bash
cd src/scripts
npx tsx rawSongIter.ts ../../data/filtered_songs_ly ../server/db/seed-songs.sql
cd ../..
```
`npx` may ask to install `tsx` the first time. This overwrites `seed-songs.sql`, but appends to `bad-songs.txt`.

### 3. Score song difficulty

`src/scripts/difficultySorter.py` scores every song in `data/filtered_songs_ly/` and writes `data/difficulty_rankings.csv`. Python dependencies are declared inside the script and locked in `difficultySorter.py.lock`, so [uv](https://docs.astral.sh/uv/) installs them automatically.

Install uv and LilyPond:
```bash
# Linux (Debian/Ubuntu)
curl -LsSf https://astral.sh/uv/install.sh | sh
sudo apt-get install lilypond
# macOS
brew install uv lilypond
# Windows
winget install astral-sh.uv
winget install LilyPond
```
Run from the project root:
```bash
uv run src/scripts/difficultySorter.py
```
Running it overwrites `data/difficulty_rankings.csv`, `data/difficulty.log`, `src/server/db/seed-difficulty.sql` and `data/converted_xml/`. The `python-ly/` folder is required at the repo root since the MusicXML converter needs `python-ly/ly/xml/xml-export.ily` from it.

### 4. Reload the db
The db:reset command will apply the difficulty scores in the songs table.

## Test accounts
| Credentials | Significance |
|---|---|
| TheNoobyApple:securepass | Admin account |
| john:jdlover | User account |

## Credits
Piano samples are from the [Salamander Grand Piano](https://archive.org/details/SalamanderGrandPianoV3) by Alexander Holm, licensed under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).

Sheet music files are from the [Mutopia Project](https://www.mutopiaproject.org/), licensed under [CC BY-SA](https://creativecommons.org/licenses/by-sa/4.0/).