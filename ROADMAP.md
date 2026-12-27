# Dood

[Reprise du développement](docs/reprise.md) · [Moteur et tests](docs/runtime.md) · [Utilisation](README.md#francais)

**Prochaine étape**

Validation réelle des fournisseurs (locaux, OAuth et API), isolation système des sous-processus de commande et tests sur réveil prolongé. Les cases cochées correspondent au code vérifié sur la branche locale `main` (0.2.0).

Créer un compagnon, choisir son modèle et lui parler. Chaque capacité doit rester accessible depuis le fil. L’animation doit refléter un événement réel quand elle indique du travail. Une promenade ou une sieste ne consomme aucun jeton.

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
- [x] Budgets par mission (jetons et appels d’outils) et journalisation des interruptions avec distinction sans effet de bord / post-mutation.
- [ ] Vérifier chaque fournisseur en conditions réelles avec texte, outils, annulation et expiration d’accès. Ajouter le repli explicite entre profils compatibles.

## P2. Actions et compétences

- [x] Retrouver le Dood dans l’état natif, vérifier ses outils, ses procédures et les chemins de fichiers dans le dossier choisi. Tester les liens symboliques et les accès entre Doods.
- [ ] Isoler les processus de commande et leurs descendants. Vérifier leurs accès aux fichiers et au réseau, leur arrêt et les volumes de sortie. Le contrôle du répertoire de départ ne suffit pas.
- [x] Catalogues progressifs et choix des outils par Dood. Recherche, navigation, développement, fichiers, bureau, calendrier interne et surveillance.
- [x] Écrire une procédure personnelle, la relire, l’activer pour un Dood et la charger à la demande.
- [ ] Proposer une procédure à partir d’une mission réussie. Présenter le texte et demander confirmation avant activation.
- [ ] Documents, tableaux, médias, calendrier système et communication via connexions optionnelles. Valider chaque intégration avant exposition.
- [ ] Création d’outils sur proposition avec validation, tests et révocation. Aucune exécution de code importé automatiquement.

## P3. Souvenirs

- [x] Historique par fil, faits personnels et partagés, recherche SQLite, ajout, oubli manuel et remplacement.
- [x] Limiter un souvenir de projet au Dood et au dossier actif. Tester le rappel et la suppression hors de cette portée.
- [x] Indiquer la source et la date d’un souvenir, permettre sa correction en place.
- [x] Discussion temporaire sans historique dans Dood, sans rappel ni outils. Afficher les conditions de conservation du fournisseur.
- [x] Recherche sémantique locale (vecteurs n-grammes + FTS5), consolidation au lancement, résolution automatique des contradictions, décroissance contrôlée des souvenirs et renforcement des faits utilisés. Tests unitaires de pertinence, contradiction, consolidation et séparation.
- [x] Partage ponctuel d’un souvenir entre deux Doods avec accord de l’utilisateur.

## P4. Développement

- [x] Sérialiser les modifications directes de fichiers, sauvegarder leur état et refuser l’annulation si le contenu a changé, même après relance.
- [ ] Prévoir la durée de conservation des sauvegardes et une purge contrôlée. Distinguer les modifications faites par commande ou par Git, hors de cette annulation.
- [x] Espace Git isolé par mission (`git_worktree` : création, revue de diff et statut principal, fusion contrôlée `--no-ff` refusant un dépôt principal sale et annulant en cas de conflit, suppression propre). Ne publie jamais automatiquement.
- [ ] Tester deux Doods en parallèle dans deux espaces, la revue sur le même état, la fusion contrôlée et le nettoyage des branches.
- [ ] Évaluer ACP comme intégration facultative pour l’éditeur et les agents externes. Garder le développement utilisable sans abonnement ni agent externe.

## P5. Missions et collaboration

- [x] Planning par Dood et par groupe, avatars, filtres, zoom continu de six heures à trente jours, navigation à la date et déplacement des missions avec validation.
- [x] Planifier depuis le fil et le planning, répéter, suspendre, décaler ou ignorer une occurrence. Suivre la fin réelle, même après 90 secondes. Détecter les interruptions sans rejouer les actions.
- [ ] Réveil après veille prolongée sur Mac réel, historique des exceptions, autres fuseaux horaires et périodes silencieuses.
- [ ] Reprendre après coupure uniquement si les effets précédents sont connus. Conserver les validations en attente et éviter les doubles exécutions.
- [x] Routines sur URL, fichier et minuterie. Délégation entre Doods et notifications par fil.
- [ ] Tester les demandes en langage naturel avec chaque fournisseur et ajouter les seuils d’importance.
- [x] Réunir des avis indépendants, une critique et une synthèse à la demande, sans rôle permanent ni coût systématique.
- [x] Connexions MCP locales facultatives par Dood (`MCPClient.swift` en JSON-RPC stdio à la demande, liste blanche `mcpServers` par Dood, validation native et catalogue différé). HTTP authentifié et connecteurs distants ensuite.

## P6. Pods et personnages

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

- [ ] Proposer de nouveaux lieux, par exemple un atelier orbital, un jardin sous dôme et une cuisine de nuit. Personnaliser sols, murs, éclairage, textiles et couleurs des meubles.
- [ ] Enrichir les silhouettes, coiffures, vêtements, mains, jambes, ailes et expressions. Rendre les variantes utilisables dans la Forge, la galerie et les fichiers .dood.
- [ ] Préserver le style de dessin animé de science-fiction décalé dans les scènes et une interface sobre dans les conversations. Utiliser des personnages originaux.

### Présence et activité

- [ ] Trois niveaux de présence. Personnalité, posture, réactions, habitudes et rythmes individuels. Garder une option de mouvement réduit.
- [x] Relier les outils réels des agents au décor des Pods (télescope pour la recherche web, console ou CRT pour le code, cuve pour la mémoire, réaction visuelle en cas d’échec ou de réussite).
- [ ] Télescope interactif pour les veilles, bibliothèque pour les souvenirs, ordinateur pour le projet, tableau pour le plan, courrier pour les résultats, calendrier pour les missions et radio pour les briefings vocaux. Garder les mêmes fonctions dans le fil.
- [ ] Préférences et relations qui évoluent avec l’usage, sous contrôle de l’utilisateur. Aucun score d’engagement ni récompense artificielle.

## P7. Partage et distribution

- [x] Export et import local .dood avec apparence, accessoires, décor et animaux. Rôle, identité et style sur accord explicite. Aperçu avant adoption et identifiant neuf à l’enregistrement.
- [ ] Compétences exportables séparément, lisibles et désactivées à l’import. Galerie communautaire facultative, modération et signalement avant publication.
- [ ] Simplifier le premier lancement en trois actions. Tests d’usage avec de nouveaux utilisateurs, captures anonymes, accessibilité et petits écrans.
- [x] Reconstruire le paquet 0.2.0 à partir des dernières sources, contrôler signature, ressources et sommes de contrôle, mesurer CPU et mémoire au repos puis vérifier l’installation macOS.
- [ ] Préparer les portages Linux et Windows après stabilisation du protocole.
