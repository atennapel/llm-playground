# Idea
This game is an idle version of World of Warcraft Forever.
Data for the game is sourced from https://www.wowhead.com/forever.
The player is in a location and sees a list of NPCs and mobs.
They can click on the NPC to talk to them. If they have a quest they can accept it.
They can click on a mob to fight it. Fighting gives XP and items.
Each location has exits to go to a different locations.

# UI
The game is text and buttons based.
Initially there will be no animations.

# Implementation
The game is implemented using HTML, Javascript and CSS.
Player progress is stored using local storage.
The game is hosted as a Github pages site (from the main branch).
The entry point is idle-wow/index.html.

# Prototype plan sketch
The prototype version will only have Northshire Abbey as a location.
1. Find Northshire Abbey on wowhead and get the data for NPCs, mobs and quests
2. Get the data and store it as a JSON
3. Create the game website which shows a list of NPCs and mobs
4. Button to talk to NPCs
5. Ability to accept quests
6. Ability to fight mobs
