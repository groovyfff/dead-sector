#!/bin/bash
# Strips unnecessary files from node_modules and keeps the Arcade-only runtime.
# Run automatically via npm postinstall

PHASER="node_modules/phaser"
if [ -d "$PHASER/types" ]; then
  rm -rf "$PHASER/plugins" "$PHASER/src" "$PHASER/changelog" "$PHASER/scripts" "$PHASER/config" "$PHASER/CITATION.cff" "$PHASER/CHANGELOG.md"
  rm -f "$PHASER/types/phaser.json" "$PHASER/types/matter.d.ts" "$PHASER/types/spine"*
  rm -f "$PHASER/dist/phaser.js" "$PHASER/dist/phaser-ie9.js" "$PHASER/dist/phaser-ie9.min.js" "$PHASER/dist/phaser-arcade-physics.js" "$PHASER/dist/phaser.esm.js" "$PHASER/dist/phaser.esm.min.js" "$PHASER/dist/phaser.min.js"
  echo "Cleaned phaser: kept only the minified Arcade Physics runtime"
fi
