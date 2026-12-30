# Dood

[Reprise du développement](docs/reprise.md) · [Moteur et tests](docs/runtime.md) · [Utilisation](README.md#francais)

## Suivi des demandes

### Version 0.3.5, build 14, 30 décembre 2026

- [x] Premier lancement avec Ooze, Brainy et Glitch. Miro, maire de Nimbo, présente la planète en trois étapes. Visite facultative et rejouable, hors équipe et sans requête au modèle.
- [x] Forge avec 14 modèles de départ, quatre nouvelles silhouettes féminines, 24 options de coiffure, 24 yeux et 20 bouches.
- [x] Douze décors animés supplémentaires, dont le pôle et ses aurores nocturnes. 29 décors de Pods. Salutations à deux mains et fruits partagés.
- [x] Fiches compactes, consignes repliables, mémoire expliquée, raccourci de modification, Doodpédia illustrée, huit onglets de réglages et aide au survol ou à la prise de focus.
- [x] Planning avec défilement, pincement et historique des 100 dernières exceptions. DoodMeet avec historique latéral, lecture sans appel et réutilisation des participants.
- [x] Veilles filtrées, GitHub détaillé, dictée sur le Mac, raccourcis proposés, reprise des médias et citations. Voir P2 à P5 et le [guide](README.md#francais).
- [x] 110 tests JavaScript, 71 Swift et 8 Rust réussis. Huit vues natives capturées. Signature ad hoc, contenu du paquet, empreintes et DMG vérifiés. Le test d’aperçu attend le document chargé avant de lire son contenu.
- [ ] Essais manuels reportés, notamment dictée sur plusieurs configurations et mesure du rappel sur un gros corpus réel. Les cases ouvertes plus bas détaillent les validations terrain.

### Version 0.3.4, build 13, 30 décembre 2026

- [x] Reprendre la requête du modèle après une expiration ou une perte de connexion, y compris au réveil du Mac et sur le modèle de secours. Conserver les résultats des outils et remplacer la réponse partielle dans la même bulle. Voir [les limites de reprise](docs/runtime.md).
- [x] Tester la veille simulée après un outil, la reprise sur le modèle de secours, les échecs répétés et l’arrêt manuel. 108 tests Node, 69 tests Swift et 8 tests Rust réussis.
- [ ] Confirmer la reprise sur une mission planifiée lors d’une veille prolongée réelle avec un fournisseur distant.

### Après 0.3.3, 30 décembre 2026 (`d3a5297`)

**Installée et relancée sur le Mac.** 103 tests Node, 68 tests Swift (1 ignoré) et 8 tests Rust réussis. Parité EN/FR vérifiée sur 1 667 clés. Signature locale et DMG contrôlés. Aucune publication distante.

- [x] **Connecteur GitHub étendu hors sandbox** (`RepositoryAPI.swift`, `Web/agent.js`, `Web/sessions.js`) : ajout de `push_branch` (via `gh auth git-credential`, sans `--force`, supportant branches de travail et `main`/`master` avec niveau d'autorisation dédié `push_main`), `create_branch`, `put_file`, `list_branches` et `get_file`. Redirection automatique des `git push` distants depuis `run_shell` vers l'outil natif.
- [x] **Autorisations GitHub pour tous les Doods (actuels et futurs)** : règles d'équipe par dépôt (`*|<repo>|<write|push_main|merge>`) configurables dans Réglages > Autonomie > Autorisations GitHub ou directement dans la fenêtre de confirmation macOS.
- [x] **Découverte dynamique OAuth et modèle de secours** (`ProviderAuth.swift`, `Web/agent.js`, `Web/app.js`, `Web/inbox.js`) : parsing et tri Codex par `visibility`/`priority` (aligné sur LaRuche), filtrage des modèles non-chat (xAI/OpenAI), découverte automatique à la connexion OAuth ou au changement de fournisseur, sélecteur natif `<select>` dans Réglages, Fiche Dood et Forge, et choix dédié du `Modèle de secours`.
- [x] **Mémoire à 3 niveaux et curateur LLM quotidien** (`MemoryStore.swift`, `Web/curator.js`, `Web/inbox.js`, `Web/app.js`) : mémoire définitive (`core`, jamais oubliée), mémoire active dans le contexte (`hot`, curseur configurable de 10 à 100 faits, défaut 50, archivage SQL sans perte à la baisse) et archive SQL à la demande (`archive`). Curateur quotidien désactivable et bouton `Forcer le curateur` dans Réglages > Général.
- [x] **Exécution parallèle par fil et pilotage en direct** (`Web/agent.js`, `engine/src/main.rs`) : plusieurs Doods travaillent simultanément sur des fils distincts avec arrêt et validations isolés par fil, plus orientation en cours de réflexion (`steer`) sans attendre la fin du tour.
- [x] **Rattrapage intelligent et statut des missions** (`Web/schedule.js`, `Sources/Dood/Monitor.swift`, `Sources/Dood/LLMClient.swift`) : rattrapage des actions manquées des 12 dernières heures au démarrage (activé par défaut, désactivable), protection contre les doublons quand la prochaine récurrence est proche, correctif `reasoning_content` sur les missions en mode réflexion et affichage de l'heure ou du compte à rebours `Prévue` dans la barre latérale.
- [x] **Réveil du Dood sur alerte de veille** (`Web/inbox.js`, `Web/agent.js`, `Sources/Dood/Monitor.swift`) : les veilles réveillent le Dood propriétaire par défaut (case `autoReact` désactivable + consignes personnalisées).
- [x] **Conversations, Tribus et ergonomie** (`Web/inbox.js`, `Web/app.js`, `Web/messages.css`, `Web/rig.js`) : dossiers Tribus repliables avec badges cartoon et halo vert de notification, glisser-déposer pour réordonner favoris, Tribus et Doods (et glisser dans/hors d'une Tribu), aperçus Markdown nettoyés, bouton retour en bas de fil, volet de détails fermé par défaut, réactions à cheval sur les bulles, miniatures pièces jointes vision DeepSeek, bandeau supérieur unifié, espacement compositeur, et correctif SVG `leftEye` vérifié sur les 11 variantes d'yeux.
- [x] **Dood de bureau et menu bord d'écran** (`Sources/Dood/DesktopPetMotion.swift`, `Sources/Dood/Edge.swift`, `Web/desktopPet.js`) : restauration automatique du Dood de bureau au lancement, sélecteur de Dood au clic droit, taille miniature 25 %, détection du sens de balayage des bureaux virtuels macOS sans pré-apparition, choix gauche/droite et haut/centre/bas du bord d'écran, transparence corrigée en mode notification/peek, restauration des notifications non lues au démarrage, et choix/ordre des Doods affichés avec apparition éphémère sur alerte.
- [x] **Sobriété énergétique** (`Sources/Dood/DesktopWidget.swift`, `Sources/Dood/Edge.swift`, `Web/app.js`, `Web/messages.css`) : arrêt des synchronisations du widget quand recouvert, arrêt des animations CSS et `CVDisplayLink` en arrière-plan ou basse consommation, limitation des moniteurs globaux et partage du `WKWebsiteDataStore` non persistant.

### Version 0.3.3, build 12, 29 décembre 2026

**Installée et relancée sur le Mac.** Profil, Doods et conversations comparés avant et après la relance. La signature locale et le DMG ont été vérifiés. Aucune publication distante.

- [x] Ancrer les astres au zoom, réserver les places des sièges, lits et perchoirs dès le déplacement. Les compagnons jouent en duo selon l’espèce, l’heure, l’espace et leur état.
- [x] Ouvrir un lieu sans réciter les anciens messages. Revenir du Pod au fil individuel ou de groupe avec le logo Dood.
- [x] Sur le bureau, suivre le regard, marcher en bas de l’écran, se balancer pendant le déplacement, tomber, se poser sur une fenêtre et en sauter. Clic droit pour rester sur place. Entrée différée deux secondes après le dernier changement de bureau macOS.
- [x] Séparer les consignes communes permanentes des souvenirs. Charger les souvenirs partagés indépendamment des souvenirs privés. Partager avec un Dood ou tous.
- [x] Conserver la lecture quand on remonte dans le fil. Reprendre le suivi en bas uniquement. Ne réserver que la place des bannières visibles.
- [x] Changer d’onglet de fiche sans reconstruire le fil. Mesure WebKit sur un fil déjà affiché de 200 messages, neuf changements de 1 à 5 ms.
- [x] Veiller sur les issues et PR via GitHub CLI en dehors du shell des Doods. Lire, créer, modifier, commenter et fusionner. Autorisation permanente par Dood et dépôt, indépendante pour les fusions. Révocation dans Réglages, Autonomie.
- [x] Arrondir la zone de saisie, masquer le modèle, remplacer le texte de la session temporaire par une icône. Joindre des documents ou images au tour en cours. Réactions aux messages.
- [x] Compter les lignes ajoutées et supprimées sur les écritures et modifications. Ouvrir un terminal zsh depuis un bloc de commande et un aperçu HTML local isolé depuis un bloc ou un fichier.

- [x] Accélérer les allers-retours entre les conversations, les Pods et le Doodarium. Sur 450 messages synthétiques, WebKit passe de 969 à 990 ms à 53 à 57 ms au retour au fil. Dans l’autre sens, les mesures passent de 124 à 129 ms à 25 à 42 ms. Afficher les entrées précédentes à la demande sans déplacer le message lu.
- [x] Adapter le saut à la marge au-dessus de la tête, chapeau et antennes compris. Tester les deux bonds avec six personnages et six tailles, de 50 à 200 %.
- [x] Vérifier le terminal zsh dans un dossier temporaire, l’isolation HTML, les compteurs d’édition, la lecture GitHub et la restitution des images au modèle simulé. 85 tests Node, 60 Swift et 7 Rust réussis. Parcours de 124 actions de scène dans WebKit.

**En cours ou à vérifier**

- [ ] Tester les pièces jointes sur chaque fournisseur distant. Valider les limites des petits contextes et les images de documents difficiles à lire. Les tests locaux ne transmettent pas les fichiers de l’utilisateur aux fournisseurs.
- [x] Veille GitHub détaillée facultative, avec commentaires et revues récentes. Limites explicites dans le README.
- [ ] Essayer le geste de balayage sur plusieurs bureaux et écrans physiques avec différentes configurations du Dock.
- [ ] Tester publication et fusion sur un dépôt de test avec autorisation. Aucune écriture GitHub pendant la validation locale.
- [x] Dictée locale dans un brouillon modifiable. Aucun envoi automatique ni mode de conversation vocale en direct.

### Fait en 0.3.2

- [x] [Carte de Nimbo](docs/screenshots/nimbo-map.png). Afficher le soleil à gauche, Pip avec son anneau en haut à droite et Plo en bas à droite. Les trois astres restent visibles de jour comme de nuit sur la carte. Vérifier leurs positions sur 2 400 heures simulées.
- [x] Séparer les astres des motifs de décor. Un seul ciel par panorama, avec défilement indépendant dans le train. Les astres se couchent derrière l’horizon dans les lieux. Sous l’eau, la marée remplace le ciel.
- [x] Faire osciller les poignées de l’Express lunaire, les lampes, les jardinières et les lanternes autour d’attaches fixes. Respecter les pauses et la réduction des animations. Vérifier les pivots dans WebKit.
- [x] Ajouter **Taille du Dood** au clic droit du personnage flottant. Six tailles de 50 à 200 %, retenues sur le Mac. Garder les pieds en place dans les limites de l’écran.
- [x] Ajouter **Démarrer Dood avec ce Mac** dans Réglages > Général. Lire le statut macOS, permettre de retirer une demande en attente et ouvrir les réglages système en cas d’autorisation requise. Aucun changement de préférence automatique.

### Vérifications de la version 0.3.2

- [x] 81 tests JavaScript, 51 tests Swift dont Ollama local et 7 tests Rust, aucun échec. Intégrité du DMG, signature et ressources contrôlées.
- [x] Vérifier les 17 biomes et 4 salles communes dans WebKit, les six dimensions du Dood flottant et la carte sur fenêtres large et étroite. Tester les statuts du démarrage avec un service simulé.

### Fait en 0.3.1

| État | Demande | Où la vérifier |
| --- | --- | --- |
| Fait | Choisir entre créer et modifier, identifier le Dood en cours et protéger le brouillon lors du changement de cible | [Forge](docs/screenshots/forge-choice.png) |
| Fait | Harmoniser les fonds de panneaux, menus et commandes en gris foncé. Conserver les couleurs des dessins et des états | Messages, réglages, Forge, Planning et fenêtres de dialogue |
| Fait | Donner un aménagement distinct à chaque biome du Pod. Les animaux suivent le résident | Changer de biome puis revenir dans le premier |
| Fait | Aménager les quatre salles communes indépendamment. Replier la bibliothèque, rechercher, glisser, poser précisément, déplacer et retirer | [Aménager dans le train](docs/screenshots/furnish.png). Alternative au glisser par clic ou flèches et Entrée |
| Fait | Reprendre le défilement du train et les animations essentielles en économie d’énergie. Respecter la pause en arrière-plan et le mouvement réduit | Express lunaire, changement de fenêtre puis retour |
| Fait | Adapter la foulée, les pattes, le demi-tour et l’arrivée. Limiter la compression au corps pendant le sommeil | [Sieste dans le train](docs/screenshots/sleep.png). Chapeau, visage et accessoires gardent leurs proportions |
| Fait | Allonger les bulles en fonction du texte et relire les dernières répliques au survol ou au clavier | [Journal défilant](docs/screenshots/scene-lines.png). Jusqu’à 24 répliques sur cinq minutes, limitées au lieu visité, sans archive permanente |
| Fait | Réduire les saccades au contact des objets | Regrouper les changements, exclure les fils du transfert de scène et écrire la sauvegarde complète hors du fil principal |
| Fait | Revenir du Planning ou d’une conversation au dernier lieu | Flèche de retour ou clic sur le logo Dood |
| Fait | Écrire au Dood détaché du bureau, le déplacer et ouvrir ses actions sans le fermer | Clic simple, glisser, clic droit pour parler, ouvrir ou masquer. Double-clic pour revenir à Dood |
| Fait | Afficher un à huit Doods avant défilement, avec ordre récent facultatif | Réglages, bord d’écran. Six visibles par défaut, indépendamment du nombre de Doods actifs |
| Fait | Épingler jusqu’à trois grands avatars en haut des conversations | Messages, épingle de la ligne du Dood |
| Fait | Relire et supprimer les conversations DoodMeet sans lancer d’appel | [DoodMeet, Historique](docs/screenshots/meet-history.png). Copie locale activée par défaut, désactivable avant l’appel. Les anciens échanges jamais enregistrés restent indisponibles |
| Fait | Consulter les souvenirs par Dood et l’index commun, ajouter un fichier ou un dossier, suivre la synchronisation et gérer les accès | [Bibliothèque sur Nimbo](docs/screenshots/nimbo-map.png). Accès conservé depuis la fiche du Dood et les réglages en mode discussion |
| Fait | Synchroniser soleil, lunes Pip et Plo, constellations, marée et lumière sur la planète et dans les lieux | Horloge du décor, heure locale, vitesses ×12, ×60, ×240 ou éclairage fixe. Planning indépendant |
| Fait | Donner une météo propre à chaque lieu, derrière les ouvertures en intérieur | Pluie, neige, temps sec ou variable. Les fonds marins montrent la marée. Pas de précipitations sous l’eau ni dans l’espace |
| Fait | Ajouter deux thèmes originaux et deux effets sonores avec réglages séparés | Ciel et ambiance ou réglages. Désactivés par défaut, réservés aux habitats au premier plan |

### Demandes antérieures déjà intégrées

- [x] **Compagnons**. Bord fixe et yeux seuls, suivi du regard, notifications du bon expéditeur, saisie rapide, dialogues privés et de groupe, vignettes animées, expressions et avatars des messages. Profil personnel facultatif et mode Discussions uniquement.
- [x] **Création**. Incubateur animé, modèles humanoïdes, galerie, export et réimport, position et couleur des yeux, pièces de corps personnalisées avec états. Bibliothèque commune aux pièces intégrées et dessinées, primitives, courbes, dessin libre, lissage, stabilisateur et gomme.
- [x] **Vie locale**. Grande scène, zoom, suivi, profondeur au sol, menus d’objets, supports et chute simulée. Visites, jeux à plusieurs, CRT lié aux tâches et compagnons visibles en réunion. Animaux, fruits, forêt, ruche, petites bêtises, fantômes de la galerie et événements sont détaillés en 0.3.0 et P6.
- [x] **Univers**. Carte, Doodpédia, histoire personnelle, carnet et dialogues liés à la situation. Le jeu local fonctionne sans appel de modèle. Les nouvelles fictives restent dans le décor et le carnet. Une anecdote inédite peut être demandée explicitement au modèle.
- [x] **Assistant indépendant**. Modèles locaux, API et OAuth, boucle avec outils, compétences, MCP local facultatif, espaces Git, missions, planning déplaçable avec zoom et veilles sans appel systématique au modèle. Voir P1, P2, P4 et P5.
- [x] **Continuité**. Historique persistant, contexte récent, résumé évolutif, journal et souvenirs durables. Curateur local, rappel, recherche, correction, compaction et reprise. Index partagé, accès par Dood, suivi des dossiers, vecteurs locaux et autorisation d’envoi au modèle actif. Voir P3.

### Pas fait ou à valider

- [ ] **Performances en charge**. Mesurer plusieurs heures sur différents Mac, avec 24 Doods, accessoires complexes, changements répétés de décor et écran externe. Contrôler les pics de mémoire, le temps des images lentes et le retour au repos. Les mesures courtes ne démontrent ni absence de fuite ni fluidité constante.
- [ ] **Ouverture de session**. Vérifier la réouverture après une déconnexion réelle sur un Mac ayant activé l’option. Les tests de bascule utilisent un service simulé afin de préserver le choix de l’utilisateur.
- [ ] **Recette macOS**. Vérifier manuellement le clic droit du Dood flottant, le placement du champ près des bords sur plusieurs écrans et le retour de veille prolongée. Le test AppKit couvre la répartition des clics simulés.
- [ ] Observer sur plusieurs semaines la fréquence des visites, des répliques et des surprises.
- [ ] Tester OAuth et les conversations très longues sur plusieurs fournisseurs. Mesurer la pertinence sur les documents réels.
- [x] Raccourcis révocables, seuils et décision sur ACP documentés en P2, P4 et P5.

### Vérifications de la version 0.3.1

- [x] 79 tests JavaScript, 48 tests Swift avec Ollama local et 7 tests Rust. Aucun échec. Contrôles de syntaxe et parité des traductions.
- [x] Parcours en fenêtre large et étroite, aménagement à la souris et au clavier, changement de lieu, reprise du train, météo, favoris, retour au Pod, historique et bibliothèque. WebKit a également exécuté 124 interactions sur des données de test.
- [x] Lave-chaussettes avec un historique simulé de 2 000 messages. Une seule sérialisation de scène de 3 882 caractères au contact au lieu de deux transferts d’environ 6,2 Mo chacun. La sauvegarde atomique sur disque reste complète.
- [x] Relevé au repos de 30 secondes, sept échantillons espacés de cinq secondes. Le processus Dood reste à 166 Mio résidents avec 0,0 % de CPU affiché. La somme des mémoires résidentes avec les quatre processus WebKit apparus au lancement atteint 587 Mio. Cette somme peut compter des pages partagées plusieurs fois. Elle ne mesure pas une scène animée en charge.
- [x] Signature locale, ressources du paquet, empreintes et intégrité du DMG vérifiées. Fils, Doods et profil identiques avant et après relance. Aucune publication distante.

## Version locale 0.3.0 · Nimbo

- [x] Réunir Doodarium, Pods et Forge sur la carte de Nimbo. Garder Messages, Planning et DoodMeet en accès direct. Ouvrir un Pod depuis la vignette du résident. Préserver le mode Discussions uniquement.
- [x] Rendre la Doodpédia consultable depuis la carte, le carnet, le contexte du Pod et les réglages. Rechercher un lieu ou une histoire en français et en anglais.
- [x] Étendre le catalogue à 17 décors de Pod, 4 espaces communs, 58 objets et 22 compagnons. Garder les anciens indices. Adapter la lumière à l’heure du Mac.
- [x] Animer les pas, les accessoires, les regards, les gestes au contact et les poses selon le caractère. Interrompre les scènes quand le travail reprend. Réagir au survol du bord, y compris pendant une sieste, et conserver le mode yeux seuls.
- [x] Enchaîner les interactions locales, par exemple frigo, cuisson, table et compagnon. Gérer les réservations d’objets, les perchoirs et les réactions du robot aspirateur. Ajouter sept tempéraments de compagnon et les affinités avec les visiteurs.
- [x] Mémoriser les trois derniers objets choisis lors des routines manuelles, les rencontres et les tours joués. Permettre de suspendre ces habitudes dans le carnet. Distinguer une visite fictive et une discussion de groupe.
- [x] Combiner 40 thèmes d’incidents et de dialogues avec le lieu, l’heure, les objets, les rencontres et le caractère. Limiter le carnet à 40 entrées par Dood et les petits accidents à un par Dood en trois heures. Faire repousser 12 variétés de fruits et renouveler le miel même après un changement de Pod.
- [x] Réserver les nouvelles fictives au CRT libre et au carnet. Aucun SMS réel, aucune requête de modèle automatique pour animer les lieux. Une demande explicite reste disponible dans le carnet.
- [x] Contrôler le catalogue et les textes dans les deux langues, les cycles de récolte, les visites, les interruptions et le passage au mode discussion. Vérifier la carte et la Doodpédia en fenêtres large et étroite.

## Livraison 0.2.3

- [x] Simplifier la fiche Activité et la mémoire du fil. Masquer les réglages avancés par défaut. Exclure les erreurs techniques du résumé.
- [x] Proposer le partage ponctuel ou persistant des extraits avec le modèle actif. Garder la recherche locale accessible.
- [x] Conserver les données de continuation pendant les appels d’outils. Tester la reprise de flux sur transport simulé.
- [x] Donner aux Doods un contexte sur Nimbo et des réactions à deux en visite et dans le Doodarium.
- [x] Dessiner les six panoramas sur une seule surface. Ajouter la récolte de fruits, la gamelle, les sauts des animaux, les menus d’objets et la pose sur des supports.
- [x] Améliorer le crayon, le lissage, le stabilisateur et la gomme vectorielle.
- [x] Lire les ressources texte publiées sur les serveurs MCP autorisés. Ajouter les procédures de recherche et de développement utiles sans autre moteur.
- [x] Étendre les surfaces aux meubles personnalisés (`surfaceHeight` et meubles à plateau plat), la gomme vectorielle aux portions de courbe quadratique (`curve`) et le choix explicite du compagnon quand plusieurs animaux habitent le pod.
- [x] Ajouter un widget terrarium vivant sur le bureau macOS (inspiré de LiveFrame : derrière les fenêtres ou flottant, tailles Medium/Large/Wide ou redimensionnement libre, déplacement libre en multi-écrans avec aimantation, mise en pause automatique au recouvrement ou en veille, et optionnel via `platformCapabilities`).
- [x] Dédupliquer et replier les sources RAG sous la réponse finale, filtrer les résultats faibles, exposer les dossiers indexés dans le prompt, ajouter le filtre `file` sur `library_search` et le consentement global par fournisseur.
- [x] Création de Dood sur demande (`create_dood`), plafond configurable (12 par défaut, 4 à 24), choix des Doods affichés sur le bord avec tri récent et défilement fluide.
- [x] Clic gauche sur l’icône de la barre des menus ouvrant le menu déroulant des conversations (clic droit pour le menu complet), édition rapide nom/rôle/prompt dans le profil, vignettes objets dans Pods, section Créations groupées par projet et chronique vivante Nimbo facultative.
- [x] Intégration native des applications macOS dans le pack `Mac & Apps` : Mail (recherche, brouillon, envoi, tri et indésirables avec validation), Rappels (`EventKit`), Notes, Raccourcis Apple (liste, exécution et création de `.shortcut` signé), Maison/HomeKit via Raccourcis et inventaire des applications installées.
- [x] Contrôle visuel de Chrome (`browser`, 28 actions) avec extension maison `Dood Browser` (`extension-chrome/`), pont WebSocket RFC 6455 sur `127.0.0.1:18419`, curseur Dood animé, groupe d’onglets vert, HUD flottant de pilotage et gestion des boîtes JS.
- [x] Contrôle visuel natif du bureau macOS (`computer`, 31 actions) avec overlay Dood + raccourci d’arrêt `Ctrl+Option+Shift+H`, arbre Accessibilité (`AXUIElement`), capture `screencapture` + Vision OCR, pipeline multimodal `LLMClient`, mappage clavier dynamique AZERTY/QWERTY, autoprotection par PID et détection de reprise en main humaine.
- [x] Extension de personnalisation Forge et Pods : nouveau créneau indépendant Cheveux (`hair` + `hairColor`, 8 coupes), 5 nouveaux yeux, 7 nouveaux chapeaux/accessoires, 5 nouveaux dos et 8 nouveaux objets de Pod interactifs (`bookshelf`, `aquarium`, `coffee`, `synth`, `beanbag`, `jukebox`, `globe`, `skateboard`).
- [ ] Tester des fournisseurs distants en conditions réelles prolongées. Évaluer la précision des résumés sur des conversations très longues.

## Décisions

- Application indépendante, moteur Rust livré avec le Mac, transport privé par tubes. Aucun compte Dood, serveur à administrer, Docker, réseau de nœuds, découverte automatique ou hiérarchie de personnages.
- Un modèle local peut rester local. Aucun basculement automatique vers un fournisseur distant. OAuth et clés API restent gérés par macOS. Le format .dood exclut les champs de connexion, les souvenirs, les dossiers et les permissions. Relire le texte libre avant de le partager.
- Réutiliser les méthodes éprouvées en réécrivant les composants utiles. Aucun moteur tiers obligatoire. Pas de console d’administration, marché de plugins, Kanban séparé ni terminologie technique imposée.
- Un module visible doit résoudre un problème concret. Les détails d’exécution se déplient depuis la conversation. Une personne peut refuser, interrompre, inspecter et annuler.
- Les cases indiquent les livraisons vérifiables. Conserver les essais sur données fictives, mesurer le repos et vérifier les deux langues à chaque version.

## P0. Inventaire

- [x] Examiner les boucles, la mémoire, les profils, les compétences, les permissions et la reprise des projets de référence. Distinguer une source d’inspiration d’une dépendance.
- [x] Conserver AppKit, les personnages SVG, la Forge vectorielle, les Pods, la profondeur, les animaux, les visites, les notifications et DoodMeet.
- [x] Documenter les responsabilités de chaque composant et les essais reproductibles.

## P1. Moteur et fournisseurs

- [x] Embarquer un moteur Rust supervisé à la demande. Journaliser les étapes et détecter les interruptions sans stocker les prompts dans le journal.
- [x] Piloter la boucle modèle, outils et résultats avec limites par profil, protection contre la répétition, compaction et annulation. Retirer les anciens adaptateurs.
- [x] Conserver la diffusion progressive, les profils par Dood et les transports locaux, API et OAuth.
- [x] Budgets par mission (jetons et appels d’outils), repli explicite entre fournisseurs configurés et journalisation des interruptions avec distinction sans effet de bord / post-mutation.
- [x] Vérifier les appels d’outils, la réponse et l’annulation avec Ollama local et `qwen3:4b-instruct`.
- [ ] Vérifier chaque autre fournisseur en conditions réelles avec texte, outils, annulation et expiration d’accès.

## P2. Actions et compétences

- [x] Retrouver le Dood dans l’état natif, vérifier ses outils, ses procédures et les chemins de fichiers dans le dossier choisi. Tester les liens symboliques et les accès entre Doods.
- [x] Isoler les processus de commande shell via bac à sable macOS Seatbelt (`sandbox-exec` limité en écriture au dossier de travail, blocage lecture `.ssh`/`.aws`/Keychains, arrêt de l’arbre de processus au timeout et sortie bornée).
- [x] Catalogues progressifs et choix des outils par Dood. Recherche web (`web_search` avec `allowed_domains`/`blocked_domains`, `web_fetch` paginé/`focus`/`probe`/PDF/fallback JS, `web_discover` multi-canaux liens/frames/sitemap/Wayback CDX/`crt.sh` + filtre `ext`, `web_deep`, `image_search`, `research_mode`, `finding` anti-compaction), documents et OCR local (`read_extract` PDF/Office/Vision), développement, fichiers, bureau (`clipboard_*`, `calendar_*`, `list_windows`, `mac_notify`, `open_mac`), utilitaires (`system_info`, `math_eval`, `todo`, `session_search`, `media_present`), calendrier interne et surveillance.
- [x] Seize compétences `SKILL.md` réécrites pour Dood (`dev-workflow`, `web-research`, `ocr-and-documents`, `cognitive-memory`, `local-git`, `long-running-work`, `deep-research-synthesis`, `watcher-design`, `mac-automation`, `browser-control`, `computer-control`, `systematic-debugging`, `paper-review`, `project-map`, `patch-review`, `test-first`), chargées uniquement à la demande via `load_skill`.
- [x] Écrire une procédure personnelle, la relire, l’activer pour un Dood et la charger à la demande.
- [x] Proposer une procédure à partir d’une mission réussie multi-étapes. Présenter le texte dans la boîte de relecture et demander confirmation avant activation.
- [x] Documents locaux (PDF, DOCX, XLSX, PPTX, RTF, images OCR), médias en fil et calendrier système macOS intégrés nativement avec permissions par pack. Connecteurs cloud externes en option via MCP.
- [x] Propositions de raccourcis déclaratifs avec aperçu et activation manuelle par Dood. Calcul et recherche dans les conversations ou la bibliothèque. Vérification des droits à chaque utilisation et révocation. Aucun code importé.

## P3. Souvenirs

- [x] Historique par fil, faits personnels et partagés, recherche SQLite, ajout, oubli manuel et remplacement.
- [x] Limiter un souvenir de projet au Dood et au dossier actif. Tester le rappel et la suppression hors de cette portée.
- [x] Indiquer la source et la date d’un souvenir, permettre sa correction en place et préparer les portées relationnelles (`relationScope`).
- [x] Discussion temporaire sans historique dans Dood, sans rappel ni outils. Afficher les conditions de conservation du fournisseur.
- [x] Recherche locale hybride (FTS5 et similarité de mots et de trigrammes), consolidation au lancement, résolution automatique des contradictions, décroissance contrôlée des souvenirs et renforcement des faits utilisés. Tests unitaires de pertinence, contradiction, consolidation et séparation.
- [x] Partage ponctuel d’un souvenir entre deux Doods avec accord de l’utilisateur.

### Conversations longues et bibliothèque locale

- [x] Fil persistant, messages récents selon le modèle, synthèse évolutive par extraits, journal quotidien, objectifs, corrections et décisions. Voir [le fonctionnement du contexte](docs/runtime.md#continuité-des-conversations).
- [x] Curateur local des préférences explicites, rappel automatique, recherche sur demande, réglages par Dood et exclusions. Test sur 1 000 messages avec rechargement du fil.
- [x] Reprise après dépassement du contexte, conservation des paires appel et résultat, test d’écriture unique et mise en attente des messages suivants.
- [x] Index propre à Dood, dossiers choisis par Dood, passages et citations, PDF, OCR, texte, sous-titres et transcription locale facultative. Recherche par mots et embeddings de phrases macOS. Autorisation distincte des extraits distants.
- [ ] Mesurer sur un corpus représentatif de plusieurs dizaines de milliers de vrais documents, avec latence, espace disque, rappel et pertinence des citations. Le test synthétique de 10 000 fichiers couvre aussi la voie vectorielle avec `DOOD_BENCH_DOCUMENTS=1`.
- [x] Actualisation facultative par dossier via FSEvents, regroupement des notifications et rattrapage des changements au démarrage.
- [x] Bibliothèque commune, partage par avatar et nom, détail par fichier avec progression, recherche et filtre des extractions ignorées.
- [x] Recherche locale explicite `/docs` et intersection des droits en groupe. Pour les demandes personnelles reconnues, bloquer le recours au shell même si la recherche est vide.
- [x] Étendre les tests de détection RAG aux reformulations (`mes doc`, `mes docs`, `mes guides`, `bouquins`, `my records`) et aux questions de suivi, avec filtrage par fichier et seuil de pertinence relatif.
- [x] Reprise de la transcription par segments dans SQLite. Au-delà de 20 000 vecteurs munis de signatures, présélection approximative par bandes puis comparaison des vecteurs complets. Les anciens vecteurs restent consultables.
- [x] Toutes les feuilles XLSX et diapositives PPTX dans les limites de lecture, DOCX, ODT, ODS, ODP, EPUB et texte des ZIP. Transcription longue, pages PDF, minutage sur formats compatibles et retrait des droits. Voir le README.
- [ ] Évaluer les corrections implicites et l’oubli sur des conversations longues, avec plusieurs fournisseurs et fenêtres de contexte.

## P4. Développement

- [x] Sérialiser les modifications directes de fichiers, sauvegarder leur état et refuser l’annulation si le contenu a changé, même après relance.
- [x] Durée de conservation des sauvegardes Undo (14 jours / 100 entrées max) avec purge automatique dans `Checkpoints.swift`.
- [x] Espace Git isolé par mission (`git_worktree` : création, revue de diff et statut principal, fusion contrôlée `--no-ff` refusant un dépôt principal sale et annulant en cas de conflit, suppression propre) avec panneau visuel Worktrees dans la fiche Dood. Ne publie jamais automatiquement.
- [x] Tester deux Doods en parallèle dans deux espaces (`git_worktree`), la revue sur le même état, la fusion contrôlée `--no-ff` et le nettoyage des branches (`testParallelTwoDoodWorktreesReviewMergeAndCleanup`).
- [x] Évaluation ACP terminée. Intégration écartée pour cette version. Dood dispose déjà du terminal, des worktrees, de sa boucle et de MCP. Un second agent exigerait un arbitrage des écritures, du contexte transmis et des confirmations. Revoir si un éditeur externe devient une cible. Aucun client ACP livré.

## P5. Missions et collaboration

- [x] Planning par Dood et par groupe, avatars, filtres, zoom continu de six heures à trente jours, navigation à la date et déplacement des missions avec validation.
- [x] Planifier depuis le fil et le planning, répéter, suspendre, décaler ou ignorer une occurrence. Suivre la fin réelle, même après 90 secondes. Détecter les interruptions sans rejouer les actions.
- [x] Heures calmes configurables (22 h–7 h) reportant automatiquement les missions non urgentes au matin.
- [ ] Confirmer le réveil après veille prolongée sur Mac réel. L’historique des exceptions et la conversion de fuseau sont intégrés.
- [x] Bandeau de reprise après coupure distinguant interruption sans effet de bord (reprise directe) et interruption post-mutation (vérification préalable).
- [x] Routines sur URL, fichier et minuterie. Délégation entre Doods et notifications par fil.
- [ ] Tester la création de veilles en langage naturel avec chaque fournisseur. Les trois seuils sont intégrés.
- [x] Réunir des avis indépendants, une critique et une synthèse à la demande, sans rôle permanent ni coût systématique.
- [x] Connexions MCP locales facultatives par Dood (`MCPClient.swift` en JSON-RPC stdio à la demande, gestion dans Réglages > Autonomie, liste blanche cochable dans la fiche Dood et validation native). HTTP authentifié et connecteurs distants ensuite.

- [x] Veilles locales sans inférence sur URL, dossier, fichier ou minuterie. Détection des transitions et persistance des empreintes. Notifications depuis le fil et le bord.
- [x] Croix et ⌘W masquent la fenêtre et le Dock. La barre des menus reste accessible. ⌘Q quitte Dood.

## P6. Pods et personnages

### Identité et univers de Nimbo

- [x] Logo DOOD seul dans l’en-tête du studio, proportions conservées.
- [x] Profil local facultatif sans compte. Pseudo, vignette photo ou Dood animé dans les messages, parcours personnel et professionnel, âge, ville, mail et Telegram. Champs privés par défaut, aperçu et choix explicite des informations partagées par Dood.
- [x] Planète et culture communes, histoire propre à chaque Dood, anecdotes rares pendant les temps libres. Réglage de fréquence et désactivation. Séparer strictement la fiction, les faits personnels et les sources documentaires. Aucune interruption des missions.


- [x] Développer de nouveaux récits en fonction des relations entre Doods et des lieux visités. Garder la fiction hors des outils, des résumés et des souvenirs réels.

### Éléments des Pods (intégrés en 0.2.0)

- [x] Remplacer le panneau mural par un téléviseur CRT déplaçable. Afficher la mission en cours, la prochaine échéance ou l’état de repos. Ouvrir le bon fil au clic. Conserver emplacement et suppression après relance.
- [x] Afficher le même téléviseur CRT dans DoodMeet. Vérifier la lisibilité à chaque zoom, le tri au sol et les scènes de groupe. Garder les Pods existants intacts.
- [x] Ajouter un vrai pelage uni, y compris noir. Vérifier les oreilles, le museau, le ventre, les pattes et la queue avec le collier désactivé.
- [x] Ajouter un lézard qui tire la langue, une méduse flottante et un mini-robot avec propulseur. Donner à chacun une démarche, un jeu, une sieste et une réaction au Dood. Permettre le choix du nom, de la couleur, des motifs et des accessoires.
- [x] Orienter les queues des animaux et les queues dessinées dans la Forge selon le sens de marche. Garder le point d’attache lors du demi-tour, du déplacement manuel et du repos.
- [x] Tapis au sol sous les pieds (tri de profondeur dédié).
- [x] Cuisine avec réfrigérateur ancré et cuisinière, enchaînement snack puis cuisson.
- [x] Coin sport avec tapis et sac de frappe, alignement des appuis, coup et balancement amorti du sac.
- [x] Varier les répliques locales selon l’objet sans répétition consécutive, avec repli sur `useN` et respect du mode de mouvement réduit.

### Diversité et personnalisation

- [x] Nouveaux lieux de Pod : Atelier Orbital, Jardin sous Dôme et Cuisine de Nuit (indices 3 à 5, conservant 0 à 2 intacts).
- [x] Nouvelles variantes d’apparence dans la Forge : cheveux indépendants (8 styles + couleur), 11 yeux, 16 chapeaux/accessoires et 11 accessoires de dos compatibles avec la galerie et les fichiers `.dood`.
- [x] Nouveaux objets de Pod interactifs (bibliothèque, aquarium, machine à café, synthétiseur, pouf nuage, jukebox néon, globe holographique, hoverboard) avec surfaces de pose et répliques EN/FR.
- [x] Préserver le style de dessin animé de science-fiction décalé dans les scènes et une interface sobre dans les conversations. Utiliser des personnages originaux.

### Présence et activité

- [x] Trois niveaux de présence configurables (Calme, Équilibré, Vif) respectant le mode de mouvement réduit.
- [x] Relier les outils réels des agents au décor des Pods (télescope pour la recherche web, console ou CRT pour le code, cuve pour la mémoire, réaction visuelle en cas d’échec ou de réussite).
- [x] Objets utilitaires cliquables en second clic dans le Pod (télescope vers les veilles, cuve vers la mémoire, console vers les worktrees Git, CRT vers la mission/conversation).
- [x] Préférences et relations qui évoluent avec l’usage, sous contrôle de l’utilisateur. Aucun score d’engagement ni récompense artificielle.

## P7. Partage et distribution

- [x] Export et import local .dood avec apparence, accessoires, décor et animaux. Rôle, identité et style sur accord explicite. Aperçu avant adoption et identifiant neuf à l’enregistrement.
- [x] Compétences exportables séparément (`.doodskill.md`), lisibles en aperçu et désactivées par défaut à l’import jusqu’à activation explicite par Dood.
- [x] Simplifier le premier lancement en trois actions (guide 3 étapes dans le fil vide, masquable et validé automatiquement).
- [x] Reconstruire le paquet 0.2.3 à partir des dernières sources, contrôler signature, ressources et sommes de contrôle, puis vérifier l’installation macOS.
- [x] Préparer les portages Linux et Windows : contrat d’interface documenté dans [docs/porting.md](docs/porting.md) et détection de capacités (`platformCapabilities`) rendant les options macOS (widget bureau, bord d’écran, OCR Vision) non bloquantes.
