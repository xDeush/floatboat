# floatboat

Finds slime and ice floors that stop a Minecraft boat at any exact position you ask for, with one piston push and no rails. Float aligning it against a block is one use of that. For Java Edition 26.2.

**Open it: https://xdeush.github.io/floatboat/**

![floatboat](preview.png)

Based on [floatcart](https://github.com/obsidivision/Minecart) by 07km, which does this with rails and minecarts. floatboat is its own code and borrows the idea and the look.

## What it does

- **Finder.** Type an exact position or a block. It searches hundreds of millions of floors in your browser and gives you a 3D view, the steps, a block list and a schematic (`.litematic`, `.schem`, `.nbt` or commands).
- **Tested builds.** Seven ready builds: floor with powder snow, floor with a cobweb, floor only, dried ghast, open trapdoor, honey block and a flying machine for lazy chunks.
- **Checker.** Paste a boat's position to see which edges are aligned and where a second boat would stop against it.
- **Rules.** What the game does to a pushed boat, with every rule marked as measured in game or read from the code.

Two ways to push: the boat on its own over a floor, or a boat that sits in a minecart. No build needs obsidian.

## How exact

| Floor | Usually within | Search time |
| --- | --- | --- |
| 5 columns | 1e-8 | under a second |
| 6 columns | 1e-9 | 10 to 20 s |
| 7 columns | 1e-11 | about a minute |
| 8 columns | the last digits the game stores | until you stop it |

The number format is the limit. Positions are stored in steps of 1.8e-12 near 10,000 and 1.5e-11 near 100,000.

## How it was tested

68 set-ups and 180 boats on a Java 26.2 Fabric server, with a Carpet bot pressing the real button. All 180 stopped at the calculated number, down to the last digit. The measurements are in [`js/results.js`](js/results.js), and the tests recalculate every one of them.

Also done by the bot in game: placing the block by hand next to an aligned boat (8 of 8) and picking the boat up with a rolling cart (12 of 12).

Not tested: Bedrock, other Java versions, mods that change boats, pistons or collisions, and loading the files inside Litematica and WorldEdit. A separate reader finds the same blocks in them.

## Run it

There is no build step. Serve the folder with any web server, for example `python -m http.server`, and open `index.html`.

```
npm test
npm run stamp
```

Run `npm run stamp` after every change. It gives the pages a new version, so nobody keeps seeing old files from the browser cache.

The blocks in the 3D view use the models and textures of the game. `python tools/textures.py <26.2 client jar>` reads them from your own copy and writes [`js/models.js`](js/models.js), with only the blocks these builds need.

## Credits

- [floatcart](https://github.com/obsidivision/Minecart) by 07km: the idea and the style this follows.
- [Source Serif 4](https://github.com/adobe-fonts/source-serif) and [Source Sans 3](https://github.com/adobe-fonts/source-sans) by Adobe, SIL Open Font License.

The block, boat and minecart textures are from Minecraft and belong to Mojang. They are here only to show the builds.

Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft.
