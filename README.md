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

**Activity** shows the next and latest missions. Expand **Model and tools** to edit the workspace or skills. In a private document search, review the destination and choose whether to share passages once, always or never. Use `/nimbo` to hear a story.

In the garden, add a moon pear tree from Outdoor. Pick a pear and drag it onto a table. Fill a bowl for a pet or invite it onto a Dood. In the Forge, use B for pencil, E for eraser and V for selection. Smoothing is optional. Set the stabilizer to zero for direct input.

Doods wander with 2.5D floor-contact depth sorting, investigate objects, gather in Pods for group chats and nap. Configure a local or remote model in Settings for conversations, delegation and missions. Tools can modify files and execute commands. Review the selected tools and permissions before assigning work.

### First launch

**Miro**, the three-eyed mayor, introduces Nimbo in three short scenes. Skip the tour or replay it from Doodpedia. He stays out of conversations, never runs tasks and uses no model. Your first team is **Ooze, Brainy and Glitch**. Switch to chat only under **Settings > General** to hide the world. The Dood profile still provides access to documents and memories.

![Miro](docs/screenshots/welcome.png)

| Where | What you can do |
| --- | --- |
| Messages | Open Activity for a compact role, expandable instructions, watchers and missions. Use the edit buttons beside the name to rename or redesign a Dood. Memory separates standing instructions, shared and private memories and the current thread. Library lists documents and creations. |
| Composer | Attach files, use a temporary session or dictate a draft for up to one minute. Dictation requires microphone permission, speech recognition and a supported on-device language. Review the text before sending. The audio stays on the Mac. |
| Timeline | Swipe to scroll. Pinch or use the slider to zoom. Edit one occurrence or a series. Review the last 100 edits and deletions in the original zone and another time zone without moving the missions. |
| DoodMeet | Browse saved transcripts in the sidebar without starting a call. Pick a previous group, reuse the participants or delete a record. Turn off local archiving before starting a meeting. |
| Nimbo | Explore 29 Pod landscapes. New destinations include mountains, a snow village, a beach, a glacier, the polar aurora, redwoods, rainforest, a cenote with Dood ruins, cacti, pyramids, a futuristic city and a neon metropolis. Look for tides, changing light, shared snacks and greetings. |
| Forge | Mix 13 forms, 24 hair options including no hair, 24 eye styles and 20 mouths. Change colors and placement separately. Hover over controls for tips. |

![Polar night](docs/screenshots/north.png)

### Models, tools and automation

Settings groups General, Models, Memory, Missions, Permissions, Tools, Desktop and World. Choose Ollama, LM Studio, an API profile (DeepSeek, OpenAI, Anthropic, Gemini, xAI, OpenRouter, Groq or a custom endpoint), or a supported OAuth sign-in (Codex or xAI). Features depend on the provider. Configure a fallback and override the default per Dood. Interrupted requests have bounded retries. Review failed missions before retrying.

Use tool packs for web research, workspaces, Git worktrees, code edits, macOS actions and browser control. Inspect line counts, review commands in the integrated terminal and preview HTML in isolation. Add Markdown skills or optional local MCP servers. Ask a Dood to propose a calculation, conversation search or library search shortcut. Test the input substitution, approve or decline, then revoke from its profile. Templates cannot install executable code.

Watcher priority filters routine updates before any model call. Critical alerts include outages, keyword transitions, reminders and requested changes. Detailed GitHub mode extends the default 30 items to 100 issues and PRs, up to 100 recent comments per feed and up to 100 reviews per PR for the three most recently updated open PRs in that sample. Configure repository trust per Dood or for the team. Direct pushes to main or master and merges have separate permissions.

### Try it

1. Open **Messages**. Click a name for a private conversation, or add multiple Doods to form a group. Sending a message or clicking **View group** gathers the participants in the first recipient's Pod or in the Doodarium, with clickable speech excerpts and an inline quick-reply bar.
2. Select **Mission** or open the interactive **Timeline** (continuous zoom from 6h to 30 days, recurring rules, drag/reschedule). Return sends the request, Shift-Return adds a line. Keep Dood running for scheduled missions. Watch them in **Pods** or **DoodMeet**. Click the movable **CRT TV** in any Pod to open the displayed mission or conversation.
3. Close the window with Command-W and move within 20 points of the middle of the right screen edge. The roster stays anchored in a fixed slot and reacts to hover with eye tracking and animations. Click a Dood to write or assign a mission, or pull the handle to open the Doodarium. When a reply arrives in the background, a mission ends or a watcher fires, the sender peeks in. A green dot marks the Dood in the roster. Click it to open the corresponding conversation, including group threads. Under Settings > General, turn on **Edge alerts · Eyes only** to show just the top of the head and eyes at a right angle to the edge. **Test edge notification** shows a six-second preview. Left-click the menu bar icon to open the Doods and conversations popover directly below it over any app (right-click for quick actions). Command-Q quits the app.
4. Open **Nimbo** to choose the Doodarium, the Forge, or a specific home. In **Pods**, drag the scene to pause camera tracking. The target resumes it. Zoom with the wheel or pinch. Adopt cats (including true solid black), dogs, space slugs, astro-lizards, floating mini-medusas and hovering mini-bots, with directional movement and species animations. Furnish Pods with movable CRT TVs, floor rugs, fridges, stoves, exercise mats and punching bags. Characters, pets and props sort dynamically by floor contact as they move, and real tool runs trigger matching Pod reactions. Each Pod holds up to 48 items.
5. The **Forge** has 14 starting designs, including four new feminine humanoids. Style pickers and sliders cycle through both built-in parts and your custom vector creations. Click any picker row or open **Parts** to browse the unified visual library (All, Built-in, Custom) with category filters, scale/rotation sliders with live readouts, and direct editing. The default limit is 12 active Doods. Settings lets you choose from 4 to 24. Command-D toggles a floating desktop Dood.

### Your profile and the world of Nimbo

**Nimbo** opens a clickable planet. Choose a Dood below the map to visit their Pod. Open **Doodpedia** for the culture, places, pets, objects, fruit and your local chronicles. Search across all sections. Turn on **Chat only** in Settings to hide the animated spaces, desktop widget and screen edge.

Select **Library** on the planet to view memories by Dood, add a file or folder, check indexing and review sharing. The same document controls remain available in chat. Sharing with Doods and allowing a remote model to read excerpts are separate choices.

Open **Furnish** in a Pod or the Doodarium. Drag an item into place or select it and click its destination. Arrow keys move the preview, Enter places it and Escape cancels. Furniture stays in its own room. Your pets follow you between Pod environments. Hover over the speech button to reread recent lines. Use the back arrow or the Dood logo to return from Planning.

Click the scene clock for **Sky and sound**. Choose local time, accelerated days or fixed light. Weather is local to each place. The planner always uses real time. Music and effects are off by default and play only in foreground habitats.

Pin up to three Doods from Messages. In Settings, show one to eight Doods at the edge before scrolling. Click the floating Dood to write or drag it to move. Right-click and choose **Dood size** to set a saved scale from 50% to 200%. In **DoodMeet**, open **History** to read or delete a saved conversation without joining a call. Clear **Keep a copy on this Mac** before a call to skip local archiving.

Under **Settings > General**, turn **Start Dood at login** on or off. If macOS requests approval, use the same control to open Login Items in System Settings.

![Nimbo map, French interface](docs/screenshots/nimbo-map.png)

In a Pod, try the lantern forest. Click the hive, collect honey and check back after a few minutes. The journal lets you pause learned preferences and friendships. Encounters, news, fiction and little notes run locally. Only the optional **Write with the model** button requests a new story from your provider.

Open **My profile** below the conversation list to choose initials, a photo or an animated Dood. Your details stay local unless you select fields for a specific Dood under **Sharing**. The app only adds those fields to private chats with that Dood. Changing a remote model requires a matching grant. Previous replies may still contain details.

In a private conversation, type `/nimbo` to hear a story without calling a model. Click the story label to browse that Dood’s illustrated journal. Choose how often stories appear or set them to **On request**.

![Local profile](docs/screenshots/profile.png)

### Messages and the desktop companion

Click the Dood logo in a Pod to return to the conversation. To place the desktop Dood on a window, release it just above an exposed top edge with room for its full height. Right-click for **Stay in place**, size or **Jump down**. After you switch Spaces, the Dood waits two seconds before catching up.

In Messages, **+** attaches up to three files of 16 MB each. Attachments are for the current turn. Dood retains their names in the transcript. Each recipient's model may receive up to 12,000 extracted characters per file and supported image inputs. The temporary session button has a clock icon. In the Memory tab, **Instructions for all Doods** applies across conversations and missions, while shared memories are recalled selectively.

Hover over a shell block and choose **Terminal** to review and run it in the sender's development workspace. This uses a separate zsh process with a two-minute limit. It can write to the project and access the network. HTML previews are local and static, with remote resources and JavaScript disabled.

For GitHub, sign in with `gh auth login` in macOS Terminal. In **Activity > Watchers**, choose GitHub and enter `owner/repository`. The first write or merge prompts for confirmation, with a choice to trust this Dood on this repository for that category. Review or revoke trust in **Settings > Permissions**. Read requests may send repository content to the selected model.

### Long conversations

Dood keeps the thread on this Mac. Open **Memory > Thread memory** to inspect the rolling digest, exclude a message from recall or set the model window. Dood can recall relevant facts automatically, look up earlier conversations and save preferences in private. See [how context works](docs/runtime.md#long-conversations).

**Settings > Memory > Local library** shows the shared index. Select **Share** to choose Doods by name and portrait. **View files** shows the passage and vector counts for each file. Enable automatic updates to index files added in Finder. Dood checks for missed changes when reopened.

Type `/docs topic` for local results without sending a request to a model. A group can search only folders shared by all its members. **Library > My documents** lets you add folders per Dood. Search locally by subject or reference. Click a citation to open a PDF page, jump to a supported media timestamp or show the file in Finder. Refresh manually or enable automatic updates on a folder. Sending passages to a remote provider requires an explicit choice for that Dood and model. Answers and source names remain in the chat.

Under **Activity > Watchers**, add a URL, a workspace file or folder, or a recurring reminder. Checks and alerts run without a model. Closing the window hides the Dock icon and keeps Dood running in the menu bar. Click its icon to reopen. Command-Q quits the app.

The local index reads PDF pages with OCR fallback, images, text and code, CSV, subtitles, RTF, DOCX, XLSX worksheets, PPTX slides, ODT, ODS, ODP, EPUB and text files inside ZIP archives. Office and archive extraction has size limits. Media uses adjacent SRT/VTT captions or optional Homebrew `ffmpeg`, `ffprobe`, `whisper-cli` and a local model. Five-minute checkpoints resume on the next scan. Large indexes use approximate vector candidates plus full-text search.

Removing a Dood revokes its library access after saving. Removing the last grant deletes that source’s local index, including its transcription checkpoints. Originals and prior conversation excerpts remain. See [implementation status](ROADMAP.md).

### Incubator and vector studio

**Forge → Vector studio** edits the silhouette. In **Parts**, pick any slot (body, eyes, mouth, accessory, back, limbs or extras) and create or edit a piece. Draw freehand or drag to create shapes. Hold Shift with the ellipse or rectangle tool for a circle or square. Select a handle and enter its X and Y coordinates. Use the arrow keys to nudge the shape. Zoom in and drag the background to pan.

Start with the rest pose. Copy it to a new state to edit speech, sleep or an expression. Mark pupil layers to follow the cursor. Saving adds a reusable copy to the unified library and makes it immediately available in the Forge sliders and visual grid. Creating a new Dood plays a skippable hatch animation.

![Forge](docs/screenshots/forge.png)
![Vector studio](docs/screenshots/vector.png)
![Doodarium](docs/screenshots/home.png)

### Installation and source build

Copy **Dood.app** from the DMG to `/Applications`. This open-source build targets Apple silicon and uses an ad-hoc signature. It is not notarised. If quarantine blocks a trusted, verified copy, run `xattr -cr /Applications/Dood.app`. Camera and microphone permissions are never requested. Optional macOS permissions (Accessibility, Screen Recording, Automation, Calendar, Reminders) are only needed if you enable the **Mac & Apps** pack or native desktop control; after updating an ad-hoc build, you can reset Accessibility with `tccutil reset Accessibility com.infinition.Dood`.

For optional visual Chrome control, unzip `dood-extension-chrome.zip` (or use the `extension-chrome` folder bundled inside `Dood.app`), open `chrome://extensions`, enable Developer mode and click **Load unpacked**. Build from source with Xcode, Swift 5.9+ and Rust using the commands below.

### Architecture and data

AppKit owns the windows, menu bar item, screen-edge monitors, SQLite memory store, native tools and optional local MCP client in `Sources/Dood`. An embedded Rust engine (`engine/src/main.rs`) manages agent steps, budgets, compaction and execution journaling over private pipes. WebKit renders local SVG assets. Configuration lives in `~/Library/Application Support/Doodarium/studio.json` alongside `memory.sqlite`, `events.sqlite` and portable `.dood` exports. See [the runtime documentation](docs/runtime.md) for architecture and test commands.

### Legal Notice

Independent project distributed under the MIT license. Any third-party marks belong to their owners. No affiliation or endorsement is implied.

<a id="francais"></a>

## Français

**Doodarium** est un habitat de bureau persistant pour macOS.

- **Dood** : l’application macOS, avec une icône dans la barre des menus qui ouvre la fenêtre des Doods et conversations juste en dessous au-dessus de n’importe quelle app.
- **Doods** : tes créatures animées et personnalisables.
- **Doodarium** : le terrarium persistant où vivent et interagissent tes Doods.
- **DoodMeet** : la vue visio multi-agents.

**Activité** montre les missions à venir et récentes. Déplie **Modèle et outils** pour régler le dossier ou les compétences. En recherche documentaire privée, vérifie la destination avant de partager les extraits une fois, toujours ou jamais. Tape `/nimbo` pour entendre une histoire.

Dans le jardin, ajoute un poirier lunaire depuis le mobilier extérieur. Cueille une poire et glisse-la sur une table. Remplis une gamelle ou invite un animal sur ton Dood. Dans la Forge, B active le crayon, E la gomme et V la sélection. Le lissage est facultatif. Mets le stabilisateur à zéro pour suivre directement ton geste.

Les Doods explorent le décor avec un tri de profondeur 2.5D au contact du sol, manipulent des objets, se réunissent dans les Pods pour les discussions de groupe et font la sieste. Configure un modèle local ou distant dans Réglages pour les discussions, les délégations et les missions. Les outils peuvent modifier des fichiers et exécuter des commandes. Vérifie les outils et autorisations avant de confier une mission.

![Pod](docs/screenshots/pods.png)

### Premier lancement

**Miro**, le maire à trois yeux, présente Nimbo en trois scènes. Passe la visite ou relance-la dans la Doodpédia. Miro ne participe ni aux conversations ni aux missions et ne sollicite aucun modèle. Ton équipe de départ réunit **Ooze, Brainy et Glitch**. Dans **Réglages > Général**, tu peux masquer le monde pour garder uniquement le chat. Les documents et les souvenirs restent accessibles dans chaque fiche.

![Miro](docs/screenshots/welcome.png)

| Vue | Utilisation |
| --- | --- |
| Messages | La fiche Activité regroupe rôle, consignes dépliables, veilles et missions. Les boutons près du nom permettent de renommer ou de modifier le Dood. Mémoire distingue les consignes, les souvenirs privés ou partagés et le fil en cours. Bibliothèque regroupe documents et créations. |
| Saisie | Joins des fichiers, ouvre une discussion temporaire ou dicte un brouillon pendant une minute. La dictée requiert le micro, la reconnaissance vocale et une langue disponible sur l’appareil. Relis le texte avant de l’envoyer. L’audio reste sur le Mac. |
| Planning | Balaye pour défiler. Pince ou utilise le curseur pour zoomer. Modifie une occurrence ou la série. Relis les 100 derniers changements et suppressions dans le fuseau d’origine et un autre fuseau sans déplacer les missions. |
| DoodMeet | Consulte les transcriptions enregistrées depuis la barre latérale sans lancer d’appel. Reprends les participants d’une réunion ou supprime son historique. Tu peux désactiver l’archivage avant de commencer. |
| Nimbo | Explore 29 décors de Pods. Les nouveautés comprennent montagne, village enneigé, plage, glacier, pôle et aurores, séquoias, forêt tropicale, cénote avec ruines Dood, cactus, pyramides, ville futuriste et métropole cyberpunk. Observe les marées, la lumière, les goûters partagés et les salutations. |
| Forge | Combine 13 formes, 24 options de coiffure dont le crâne nu, 24 styles d’yeux et 20 bouches. Ajuste séparément couleurs et positions. Survole les commandes pour afficher leur aide. |

![Nuit polaire](docs/screenshots/north.png)

### Modèles, outils et automatisation

Les réglages regroupent Général, Modèles, Mémoire, Missions, Autorisations, Outils, Bureau et Univers. Choisis Ollama, LM Studio, une API (DeepSeek, OpenAI, Anthropic, Gemini, xAI, OpenRouter, Groq ou une adresse personnalisée) ou une connexion OAuth compatible (Codex ou xAI). Les fonctions dépendent du fournisseur. Choisis un modèle de secours et ajuste le modèle par Dood. Le nombre de reprises après une coupure est limité. Vérifie les missions en échec avant de les relancer.

Les outils couvrent la recherche web, les dossiers de travail, les worktrees Git, l’édition de code, macOS et le navigateur. Vérifie les lignes modifiées, les commandes dans le terminal intégré et les aperçus HTML isolés. Ajoute des compétences Markdown ou des serveurs MCP locaux. Demande à un Dood de proposer un raccourci de calcul ou de recherche dans les conversations ou la bibliothèque. Vérifie l’aperçu avec une valeur, accepte ou refuse, puis révoque depuis sa fiche. Ces modèles ne peuvent installer aucun code exécutable.

Le seuil des veilles filtre les changements avant tout appel au modèle. Pannes, transitions de mots clés, rappels et demandes de correction sont critiques. Le suivi GitHub détaillé passe de 30 à 100 issues et PR, avec jusqu’à 100 commentaires récents par flux et 100 revues par PR pour les trois PR ouvertes les plus récemment mises à jour dans cet échantillon. La confiance se règle par dépôt pour un Dood ou toute l’équipe. Les envois directs sur main ou master et les fusions ont des autorisations distinctes.

### Prise en main

1. Ouvre **Messages**. Clique sur un Dood pour lui parler en privé, ou ajoute plusieurs Doods pour former un groupe. L’envoi d’un message ou le bouton **Voir le groupe** réunit les participants dans le Pod du premier destinataire ou dans le Doodarium, avec des bulles d’extrait cliquables et une barre de réponse rapide intégrée.
2. Choisis **Mission** ou ouvre le **Planning** interactif (zoom continu de 6 h à 30 jours, récurrences, déplacement). Appuie sur Entrée pour envoyer, Maj-Entrée pour un saut de ligne. Laisse Dood ouvert pour les missions planifiées. Observe-les dans **Pods** ou **DoodMeet**. Clique sur le **téléviseur CRT** déplaçable d’un Pod pour ouvrir la mission ou le fil affiché.
3. Ferme la fenêtre avec Command-W puis approche le pointeur à moins de 20 points du milieu du bord droit. La pile reste ancrée à position fixe et réagit au survol (regard, posture, animations). Clique sur un Dood pour écrire ou tire la poignée pour ouvrir le Doodarium. Le Dood pointe le nez quand une réponse arrive en arrière-plan, qu’une mission se termine ou qu’une surveillance se déclenche. Au survol, un point vert identifie l’expéditeur. Clique sur ce Dood pour ouvrir la bonne conversation, y compris en groupe. Dans Réglages > Général, active **Notifications de bord · Yeux seuls** pour cadrer le haut de la tête et les yeux à 90°. **Tester la notification de bord** lance un aperçu de six secondes. Un clic gauche sur l’icône dans la barre des menus ouvre la fenêtre des Doods et conversations juste en dessous au-dessus de n’importe quelle app (clic droit pour le menu rapide). Command-Q quitte l’app.
4. Ouvre **Nimbo** pour rejoindre le Doodarium, la Forge ou le logement d’un Dood. Dans **Pods**, glisse le fond pour suspendre le suivi, utilise la cible pour le reprendre. La molette et le pincement règlent le zoom. Adopte chats (dont noir uni), chiens, limaces astrales, astro-lézards, mini-méduses flottantes et mini-robots à propulseur, avec orientation selon le trajet et animations par espèce. Aménage les Pods avec téléviseur CRT, tapis au sol, réfrigérateur, cuisinière, tapis de sport et sac de frappe. Les personnages, animaux et objets passent devant ou derrière selon leur point de contact au sol, et les outils réels des agents déclenchent des réactions dans le décor. Chaque pod accepte 48 éléments.
5. La **Forge** propose 14 modèles de départ dont quatre nouveaux humanoïdes féminins. Les curseurs et sélecteurs de Style parcourent à la fois les pièces de base et tes créations perso. Clique sur une ligne ou ouvre **Pièces** pour parcourir la bibliothèque visuelle unifiée (Tout, De base, Perso) avec filtres par catégorie, curseurs de taille/rotation avec valeurs en direct et édition directe. La limite par défaut est de 12 Doods actifs. Tu peux choisir de 4 à 24 dans les réglages. Command-D affiche un Dood flottant sur le bureau.

### Ton profil et le monde de Nimbo

**Nimbo** ouvre une planète cliquable. Choisis un Dood sous la carte pour le rejoindre chez lui. Dans la **Doodpédia**, une recherche couvre la civilisation, les lieux, les compagnons, les objets, le verger et les chroniques locales. Le réglage **Discussions uniquement** masque les scènes, le widget et le bord d’écran.

Ouvre la **Bibliothèque** sur la planète pour consulter les souvenirs par Dood, ajouter un fichier ou un dossier, suivre l’indexation et gérer les accès. Les commandes restent accessibles depuis la conversation. Partager avec un Dood et autoriser un modèle distant à recevoir des extraits sont deux choix distincts.

Dans un Pod ou le Doodarium, ouvre **Aménager**. Glisse un objet ou sélectionne-le puis clique à destination. Au clavier, déplace l’aperçu avec les flèches, valide avec Entrée ou annule avec Échap. Les meubles restent dans leur décor. Les compagnons suivent leur Dood entre les biomes du Pod. Survole le bouton de dialogue pour relire les dernières répliques. Depuis le Planning, la flèche de retour et le logo Dood ramènent au dernier lieu.

Clique sur l’horloge du décor pour ouvrir **Ciel et ambiance**. Choisis l’heure locale, un cycle accéléré ou une lumière fixe. Chaque lieu a sa météo. Le planning garde l’heure réelle. Musique et effets sont désactivés par défaut et réservés aux habitats au premier plan.

Épingle jusqu’à trois Doods depuis Messages. Dans les réglages, choisis de un à huit Doods visibles sur le bord avant défilement. Clique sur le Dood flottant pour écrire ou glisse-le pour le déplacer. Un clic droit ouvre **Taille du Dood**. Le choix de 50 à 200 % est mémorisé sur ce Mac. Dans **DoodMeet**, ouvre **Historique** pour relire ou supprimer un échange sans lancer d’appel. Décoche **Garder une copie sur ce Mac** avant l’appel pour désactiver son archivage.

Dans **Réglages > Général**, active ou désactive **Démarrer Dood avec ce Mac**. Si macOS demande une autorisation, le même bouton ouvre les options de connexion des Réglages Système.

![Carte de Nimbo](docs/screenshots/nimbo-map.png)

Dans un Pod, choisis la **Forêt des lanternes**. Clique sur la ruche, récolte du miel et reviens quelques minutes plus tard. Le carnet permet de mettre les habitudes et les affinités en pause. Les rencontres, les nouvelles et les petits mots sont simulés localement. Le bouton facultatif **Écrire avec le modèle** demande une histoire à ton fournisseur.

![La ruche et le robot de compagnie dans la forêt](docs/screenshots/honey-wood.png)

Ouvre **Mon profil** sous la liste des conversations. Choisis tes initiales, une photo ou un Dood animé. Dans **Partage**, coche les champs à communiquer à chaque Dood. L’application les joint uniquement à tes discussions privées avec lui. Pour un modèle distant, l’autorisation doit correspondre au fournisseur et au modèle. Une réponse antérieure peut déjà contenir ces informations.

Écris `/nimbo` dans une discussion privée pour demander une histoire sans appeler de modèle. Clique sur la pastille du récit pour retrouver le carnet illustré de ce Dood. Règle la fréquence ou choisis **Sur demande**.

![Carnet de Nimbo](docs/screenshots/nimbo.png)

### Messages et compagnon de bureau

Dans un Pod, clique sur le logo Dood pour revenir au fil. Pour poser le Dood du bureau sur une fenêtre, lâche-le juste au-dessus d’un bord dégagé, avec assez de place pour sa tête. Le clic droit propose **Rester sur place**, la taille et **Sauter au sol**. Après un changement de bureau macOS, il attend deux secondes avant de te rejoindre.

Dans Messages, **+** joint jusqu’à trois fichiers de 16 Mo chacun au tour en cours. Le fil conserve leur nom. Chaque modèle destinataire peut recevoir jusqu’à 12 000 caractères extraits par fichier ainsi que les images compatibles. L’horloge ouvre une discussion temporaire. Dans Mémoire, **Consignes pour tous les Doods** s’applique aux conversations et missions. Les souvenirs partagés sont rappelés selon leur pertinence.

Survole un bloc de commandes et choisis **Terminal** pour le relire et le lancer dans le dossier du Dood auteur. La commande tourne dans un processus zsh séparé pendant deux minutes au maximum. Elle peut écrire dans le projet et accéder au réseau. L’aperçu HTML est statique et local, sans ressources distantes ni JavaScript.

Pour GitHub, connecte-toi avec `gh auth login` dans le Terminal du Mac. Dans **Activité > Veilles**, choisis GitHub et saisis `propriétaire/dépôt`. Au premier envoi ou à la première fusion, tu peux autoriser ce Dood pour ce dépôt et cette catégorie d’actions. Vérifie ou révoque les autorisations dans **Réglages > Autorisations**. Une lecture peut transmettre du contenu du dépôt au modèle choisi.

### Conversations longues

Dood garde le fil sur ce Mac. Ouvre **Mémoire > Mémoire du fil** pour consulter le résumé évolutif, exclure un message du rappel ou régler la fenêtre du modèle. Dood peut rappeler spontanément des faits pertinents, chercher dans les échanges et enregistrer tes préférences en privé. Voir [le fonctionnement du contexte](docs/runtime.md#continuité-des-conversations).

**Réglages > Mémoire > Bibliothèque locale** affiche l’index commun. Clique sur **Partager** pour choisir les Doods par nom et avatar. **Voir les fichiers** indique le nombre de passages et de vecteurs par fichier. Active le suivi pour indexer les ajouts depuis le Finder. Dood rattrape les changements à la réouverture.

Tape `/docs sujet` pour chercher sur le Mac sans solliciter de modèle. En groupe, seuls les dossiers accessibles à tous les participants sont consultés. **Bibliothèque > Mes documents** permet de choisir des dossiers par Dood et de chercher par sujet ou référence. Clique sur une citation pour ouvrir la page du PDF, atteindre le minutage d’un média compatible ou retrouver le fichier dans le Finder. Actualise manuellement ou active la mise à jour automatique du dossier. L’envoi des extraits à un fournisseur distant demande un accord par Dood et par modèle. Les réponses et les noms de sources restent dans le fil.

Dans **Activité > Veilles**, ajoute une page web, un fichier ou un dossier de travail, ou un rappel périodique. Les contrôles et les alertes fonctionnent sans modèle. Fermer la fenêtre masque l’icône du Dock et laisse Dood actif dans la barre des menus. Clique sur son icône pour le rouvrir. ⌘Q quitte l’application.

L’index local lit les PDF avec OCR de secours, les images, le texte et le code, CSV, sous-titres, RTF, DOCX, feuilles XLSX, diapositives PPTX, ODT, ODS, ODP, EPUB et fichiers texte des ZIP. Des limites de taille encadrent les formats bureautiques et les archives. Pour les médias, ajoute un fichier SRT ou VTT du même nom ou installe `ffmpeg`, `ffprobe` et `whisper-cli` via Homebrew avec un modèle local. La transcription reprend par tranches de cinq minutes à la prochaine analyse. Les gros index combinent présélection vectorielle approximative et recherche plein texte.

Retirer un Dood révoque ses accès après enregistrement. Au dernier retrait d’accès, Dood efface l’index de la source et les fragments de transcription. Les originaux et les extraits déjà envoyés restent en place. Voir [l’avancement](ROADMAP.md).

### Incubateur et atelier vectoriel

**Forge → Atelier vectoriel** ouvre la silhouette. Dans **Pièces**, sélectionne un emplacement (corps, yeux, bouche, accessoire, dos, membres ou extras) puis crée ou modifie une pièce. Dessine au crayon ou utilise les formes. Maintiens Maj pour obtenir un cercle ou un carré. Clique sur un point pour modifier ses coordonnées X et Y. Les flèches déplacent la forme. Après un zoom, glisse le fond pour déplacer la vue.

Dessine le repos puis copie-le dans l’état que tu souhaites ajuster. Coche **Suit le regard** sur une pupille. Chaque enregistrement ajoute la pièce à la bibliothèque unifiée et la rend aussitôt sélectionnable dans les curseurs de Style et la grille visuelle. La création déclenche une éclosion que tu peux passer.

![Éclosion](docs/screenshots/hatch.png)

<p align="center"><img src="docs/screenshots/edge.png" width="220" alt="Bord réactif"></p>

### Installation et compilation

Glisse **Dood.app** du DMG vers `/Applications`. Cette version open source pour Mac Apple Silicon est signée en ad hoc et non notariée. Si la quarantaine bloque une copie dont tu as vérifié la provenance et la somme de contrôle, utilise `xattr -cr /Applications/Dood.app`. Aucun accès à la caméra ou au micro n’est demandé. Les permissions macOS facultatives (Accessibilité, Enregistrement d’écran, Automatisation, Calendrier, Rappels) ne servent que si tu actives le pack **Mac & Apps** ou le contrôle du bureau ; après une mise à jour ad hoc, tu peux réinitialiser Accessibilité avec `tccutil reset Accessibility com.infinition.Dood`.

Pour le contrôle visuel facultatif de Chrome, dézippe `dood-extension-chrome.zip` (ou utilise le dossier `extension-chrome` embarqué dans `Dood.app`), ouvre `chrome://extensions`, active le mode développeur et clique sur **Charger l’extension non empaquetée**. Pour compiler depuis les sources, utilise Xcode, Swift 5.9+ et Rust :

```sh
swift test
node --test Tests/*.test.cjs
(cd engine && cargo test)
scripts/build_app.sh --dmg --install
(cd dist && shasum -a 256 -c checksums-sha256.txt)
```

### Architecture et données

AppKit gère les fenêtres, l’icône de barre des menus, le bord réactif, la mémoire SQLite, les outils natifs et le client MCP local facultatif dans `Sources/Dood`. Un moteur Rust embarqué (`engine/src/main.rs`) pilote les étapes, les budgets, la compaction et la journalisation sur tubes privés. WebKit affiche les scènes SVG embarquées. Les créations et réglages sont stockés dans `~/Library/Application Support/Doodarium/studio.json` avec `memory.sqlite`, `events.sqlite` et l’import/export `.dood`. [La documentation du moteur](docs/runtime.md) détaille le fonctionnement et la suite de vérification.

| Module | Rôle |
| --- | --- |
| `engine/src/main.rs` et `Sources/Dood/Engine.swift` | Moteur Rust embarqué, budgets, compaction et journal SQLite |
| `Sources/Dood/MemoryStore.swift` et `MCPClient.swift` | Mémoire locale hybride (FTS5 et trigrammes), contradictions, MCP stdio |
| `Sources/Dood/ToolAccess.swift`, `ToolRunner.swift`, `Checkpoints.swift` | Permissions natives, worktrees Git contrôlés et annulation persistante |
| `Web/creatures.js`, `Web/rig.js` et `Web/catalog.js` | Silhouettes, pièces, queues orientées, bibliothèque visuelle et curseurs |
| `Web/incubator.js`, `Web/vector.js` et `Web/exchange.js` | Cuve animée, éditeur vectoriel par calques et import/export `.dood` |
| `Web/inbox.js`, `Web/timeline.js`, `Web/sessions.js`, `Web/social.js` | Fils, planning interactif, discussions temporaires, avis croisés et visites |
| `Web/worlds.js`, `Web/decor.js`, `Web/pods.js`, `Web/habits.js` | Décors, CRT, mobilier, animaux animés, pelages unis et caméra |
| `Web/life.js`, `Web/commons.js`, `Web/edge.js` | Routines autonomes, tri 2.5D, réactions agents, lieux communs et bord fixe |
| `Web/app.js`, `Web/agent.js` et `Web/locales/` | Navigation, boucle agentique, outils différés et traductions EN/FR |

![DoodMeet](docs/screenshots/meet.png)

### Mention légale

Projet indépendant distribué sous licence MIT. Les marques tierces appartiennent à leurs titulaires. Aucune affiliation ni approbation de leur part n’est revendiquée.
