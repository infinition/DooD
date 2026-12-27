<div align="center">
<img src=".github/Doodarium.png" width="160" alt="Doodarium">

# Doodarium

**Native macOS desktop habitat for animated Doods: persistent Doodarium terrarium, private Pods, unified vector Forge, screen-edge roster, menu bar conversation popover and DoodMeet.**

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
![macOS 13+](https://img.shields.io/badge/macOS-13%2B-000000?logo=apple)
![Swift](https://img.shields.io/badge/Swift-AppKit-F05138?logo=swift&logoColor=white)
[![CI](https://github.com/infinition/DooD/actions/workflows/ci.yml/badge.svg)](https://github.com/infinition/DooD/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/infinition/DooD)](https://github.com/infinition/DooD/releases/latest)

[English](#english) | [Français](#francais)

</div>

---

![Messages](docs/screenshots/chat.png)

## English

**Doodarium** is a persistent desktop habitat for macOS.

- **Dood**: the macOS app, with a menu bar icon that drops the conversations popover right underneath over any app.
- **Doods**: your customizable animated creatures.
- **Doodarium**: the persistent shared terrarium where your Doods live and interact.
- **DoodMeet**: the multi-agent video call view.

Doods wander with 2.5D floor-contact depth sorting, investigate objects, gather in Pods for group chats and nap. Configure a local or remote model in Settings for conversations, delegation and missions. Tools can modify files and execute commands. Review the selected tools and permissions before assigning work.

### Try it

1. **Messages** opens at launch. Click a name for a private conversation, or add multiple Doods to form a group. Sending a message or clicking **View group** gathers the participants in the first recipient's Pod or in the Doodarium, with clickable speech excerpts and an inline quick-reply bar.
2. Select **Mission** and optionally set a date. Return sends the request, Shift-Return adds a line. Keep Dood running for scheduled missions. Watch them in **Pods** or **DoodMeet**. Click the wall display to open the chat.
3. Close the window with Command-W and move within 20 points of the middle of the right screen edge. The roster stays anchored in a fixed slot and reacts to hover with eye tracking and animations. Click a Dood to write or assign a mission, or pull the handle to open the Doodarium. When a reply arrives in the background, a mission ends or a watcher fires, the sender peeks in. A green dot marks the Dood in the roster. Click it to open the corresponding conversation, including group threads. Under Settings > General, turn on **Edge alerts · Eyes only** to show just the top of the head and eyes at a right angle to the edge. **Test edge notification** shows a six-second preview. Left-click the menu bar icon to open the Doods and conversations popover directly below it over any app (right-click for quick actions). Command-Q quits the app.
4. In **Pods**, drag the scene to pause camera tracking. The target resumes it. Zoom with the wheel or pinch. Click a pet to play fetch, pet it, let it nap or change its appearance. Drag an object to place it and click to use it. Characters, pets and props sort dynamically by floor contact as they move. Each Pod holds up to 48 items.
5. The **Forge** has eight starter Doods including two humanoids. Style pickers and sliders cycle through both built-in parts and your custom vector creations. Click any picker row or open **Parts** to browse the unified visual library (All, Built-in, Custom) with category filters, scale/rotation sliders with live readouts, and direct editing. Up to eight Doods can be active. Command-D toggles a floating desktop Dood.

### Incubator and vector studio

**Forge → Vector studio** edits the silhouette. In **Parts**, pick any slot (body, eyes, mouth, accessory, back, limbs or extras) and create or edit a piece. Draw freehand or drag to create shapes. Hold Shift with the ellipse or rectangle tool for a circle or square. Select a handle and enter its X and Y coordinates. Use the arrow keys to nudge the shape. Zoom in and drag the background to pan.

Start with the rest pose. Copy it to a new state to edit speech, sleep or an expression. Mark pupil layers to follow the cursor. Saving adds a reusable copy to the unified library and makes it immediately available in the Forge sliders and visual grid. Creating a new Dood plays a skippable hatch animation.

![Forge](docs/screenshots/forge.png)
![Vector studio](docs/screenshots/vector.png)
![Doodarium](docs/screenshots/home.png)

### Installation and source build

Copy **Dood.app** from the DMG to `/Applications`. This open-source build targets Apple silicon and uses an ad-hoc signature. It is not notarised. If quarantine blocks a trusted, verified copy, run `xattr -cr /Applications/Dood.app`. No Accessibility, camera or microphone permission is required. Build with Xcode and Swift 5.9 or later using the commands below.

### Architecture and data

AppKit owns the windows, menu bar item and screen-edge monitors in `Sources/Dood`. WebKit renders local SVG assets. The screen-edge monitor listens for pointer movement and clicks without storing them. The app writes configuration to `~/Library/Application Support/Doodarium/studio.json`. Messages, local missions, custom parts and gallery snapshots are stored in that file as plain text. The DoodMeet transcript and camera positions are temporary. See [the runtime interface](docs/runtime.md) for details of the agent loop, providers and LaRuche codec.

### Legal Notice

Independent project distributed under the MIT license. Any third-party marks belong to their owners. No affiliation or endorsement is implied.

<a id="francais"></a>

## Français

**Doodarium** est un habitat de bureau persistant pour macOS.

- **Dood** : l’application macOS, avec une icône dans la barre des menus qui ouvre la fenêtre des Doods et conversations juste en dessous au-dessus de n’importe quelle app.
- **Doods** : tes créatures animées et personnalisables.
- **Doodarium** : le terrarium persistant où vivent et interagissent tes Doods.
- **DoodMeet** : la vue visio multi-agents.

Les Doods explorent le décor avec un tri de profondeur 2.5D au contact du sol, manipulent des objets, se réunissent dans les Pods pour les discussions de groupe et font la sieste. Configure un modèle local ou distant dans Réglages pour les discussions, les délégations et les missions. Les outils peuvent modifier des fichiers et exécuter des commandes. Vérifie les outils et autorisations avant de confier une mission.

![Pod](docs/screenshots/pods.png)

### Prise en main

1. **Messages** s’ouvre au lancement. Clique sur un Dood pour lui parler en privé, ou ajoute plusieurs Doods pour former un groupe. L’envoi d’un message ou le bouton **Voir le groupe** réunit les participants dans le Pod du premier destinataire ou dans le Doodarium, avec des bulles d’extrait cliquables et une barre de réponse rapide intégrée.
2. Choisis **Mission**, indique éventuellement une date, puis appuie sur Entrée. Maj-Entrée insère un saut de ligne. Laisse Dood ouvert pour les missions planifiées. Observe-les dans **Pods** ou **DoodMeet**. L’écran du pod ouvre la conversation.
3. Ferme la fenêtre avec Command-W puis approche le pointeur à moins de 20 points du milieu du bord droit. La pile reste ancrée à position fixe et réagit au survol (regard, posture, animations). Clique sur un Dood pour écrire ou tire la poignée pour ouvrir le Doodarium. Le Dood pointe le nez quand une réponse arrive en arrière-plan, qu’une mission se termine ou qu’une surveillance se déclenche. Au survol, un point vert identifie l’expéditeur. Clique sur ce Dood pour ouvrir la bonne conversation, y compris en groupe. Dans Réglages > Général, active **Notifications de bord · Yeux seuls** pour cadrer le haut de la tête et les yeux à 90°. **Tester la notification de bord** lance un aperçu de six secondes. Un clic gauche sur l’icône dans la barre des menus ouvre la fenêtre des Doods et conversations juste en dessous au-dessus de n’importe quelle app (clic droit pour le menu rapide). Command-Q quitte l’app.
4. Dans **Pods**, glisse le fond pour suspendre le suivi, utilise la cible pour le reprendre. La molette et le pincement règlent le zoom. Clique sur un animal pour lui lancer la balle, le caresser, le faire dormir ou le personnaliser. Les personnages, animaux et objets passent devant ou derrière selon leur point de contact au sol. Chaque pod accepte 48 éléments.
5. La **Forge** propose huit Doods de départ dont deux humanoïdes. Les curseurs et sélecteurs de Style parcourent à la fois les pièces de base et tes créations perso. Clique sur une ligne ou ouvre **Pièces** pour parcourir la bibliothèque visuelle unifiée (Tout, De base, Perso) avec filtres par catégorie, curseurs de taille/rotation avec valeurs en direct et édition directe. La limite est de huit Doods actifs. Command-D affiche un Dood flottant sur le bureau.

### Incubateur et atelier vectoriel

**Forge → Atelier vectoriel** ouvre la silhouette. Dans **Pièces**, sélectionne un emplacement (corps, yeux, bouche, accessoire, dos, membres ou extras) puis crée ou modifie une pièce. Dessine au crayon ou utilise les formes. Maintiens Maj pour obtenir un cercle ou un carré. Clique sur un point pour modifier ses coordonnées X et Y. Les flèches déplacent la forme. Après un zoom, glisse le fond pour déplacer la vue.

Dessine le repos puis copie-le dans l’état que tu souhaites ajuster. Coche **Suit le regard** sur une pupille. Chaque enregistrement ajoute la pièce à la bibliothèque unifiée et la rend aussitôt sélectionnable dans les curseurs de Style et la grille visuelle. La création déclenche une éclosion que tu peux passer.

![Éclosion](docs/screenshots/hatch.png)

<p align="center"><img src="docs/screenshots/edge.png" width="220" alt="Bord réactif"></p>

### Installation et compilation

Glisse **Dood.app** du DMG vers `/Applications`. Cette version open source pour Mac Apple Silicon est signée en ad hoc et non notariée. Si la quarantaine bloque une copie dont tu as vérifié la provenance et la somme de contrôle, utilise `xattr -cr /Applications/Dood.app`. L’app ne demande aucun accès à la caméra, au micro ou aux fonctions d’accessibilité. Pour compiler, utilise Xcode et Swift 5.9 ou plus récent.

```sh
swift test
node --test Tests/*.test.cjs
scripts/build_app.sh
open dist/Dood.app
scripts/build_app.sh --install
scripts/build_app.sh --dmg
(cd dist && shasum -a 256 -c checksums-sha256.txt)
```

### Architecture et données

AppKit gère les fenêtres, l’icône de barre des menus et le bord réactif dans `Sources/Dood`. WebKit affiche les scènes SVG embarquées. Les créations et réglages sont dans `~/Library/Application Support/Doodarium/studio.json`. Les conversations, le planning, les pièces perso et la galerie sont enregistrés en clair dans ce fichier. Le fil DoodMeet et la position de la caméra sont temporaires. [Le contrat du moteur](docs/runtime.md) décrit la boucle, les fournisseurs et le codec LaRuche.

| Module | Rôle |
| --- | --- |
| `Web/creatures.js`, `Web/rig.js` et `Web/catalog.js` | Silhouettes, pièces, bibliothèque visuelle unifiée et curseurs |
| `Web/incubator.js` et `Web/vector.js` | Cuve animée, éditeur vectoriel par calques et variantes |
| `Web/inbox.js`, `Web/runtime.js`, `Web/portraits.js` et `Web/social.js` | Fils, missions, visites de groupe, bulles en scène et miniatures |
| `Web/commons.js`, `Web/habits.js` et `Web/edge.js` | Lieux communs, routines des animaux et bord réactif ancré |
| `Web/worlds.js` et `Web/pods.js` | Décors, objets, animaux, caméra et fonction `podContext` |
| `Web/life.js` | Routines autonomes, tri de profondeur 2.5D et interactions |
| `Web/activity.js` | État des tâches et notifications |
| `Web/app.js` et `Web/locales/` | Navigation, édition et traductions EN/FR |

![DoodMeet](docs/screenshots/meet.png)

### Mention légale

Projet indépendant distribué sous licence MIT. Les marques tierces appartiennent à leurs titulaires. Aucune affiliation ni approbation de leur part n’est revendiquée.
