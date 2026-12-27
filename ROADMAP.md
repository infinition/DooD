# Dood

Créer un compagnon, choisir son modèle et lui parler. Chaque capacité doit rester accessible depuis le fil. L’animation doit refléter un événement réel quand elle indique du travail. Une promenade ou une sieste ne consomme aucun jeton.

## Décisions

- Application indépendante, moteur Rust livré avec le Mac, transport privé par tubes. Aucun compte Dood, serveur à administrer, Docker, réseau de nœuds, découverte automatique ou hiérarchie de personnages.
- Un modèle local peut rester local. Aucun basculement automatique vers un fournisseur distant. OAuth et clés API restent gérés par macOS. Les clés, souvenirs, chemins privés et permissions ne voyagent jamais dans une création.
- Réutiliser les méthodes éprouvées en réécrivant les composants utiles. Aucun moteur tiers obligatoire. Pas de console d’administration, marché de plugins, Kanban séparé ni terminologie technique imposée.
- Un module visible doit résoudre un problème concret. Les détails d’exécution se déplient depuis la conversation. Une personne peut refuser, interrompre, inspecter et annuler.
- Les cases indiquent les livraisons vérifiables. Conserver les essais sur données fictives, mesurer le repos et vérifier les deux langues à chaque version.

## P0. Inventaire

- [x] Examiner les boucles, la mémoire, les profils, les compétences, les permissions et la reprise des projets de référence. Distinguer une source d’inspiration d’une dépendance.
- [x] Conserver AppKit, les personnages SVG, la Forge vectorielle, les Pods, la profondeur, les animaux, les visites, les notifications et DoodMeet.
- [ ] Documenter les responsabilités de chaque composant et les essais reproductibles.

## P1. Moteur et fournisseurs

- [x] Embarquer un moteur Rust supervisé à la demande. Journaliser les étapes et détecter les interruptions sans stocker les prompts dans le journal.
- [x] Piloter la boucle modèle, outils et résultats avec limites par profil, protection contre la répétition, compaction et annulation. Retirer les anciens adaptateurs.
- [x] Conserver la diffusion progressive, les profils par Dood et les transports locaux, API et OAuth.
- [ ] Vérifier chaque fournisseur en conditions réelles avec texte, outils, annulation et expiration d’accès. Ajouter le repli explicite entre profils compatibles et les budgets par mission.

## P2. Actions et compétences

- [ ] Vérifier les droits dans la couche native, le dossier réel, les permissions par capacité et les limites des commandes. Éviter les accès transversaux.
- [x] Catalogues progressifs et choix des outils par Dood. Recherche, navigation, développement, fichiers, bureau, calendrier interne et surveillance.
- [ ] Ajouter des compétences depuis une procédure personnelle, les réutiliser à la demande et demander confirmation avant d’activer une procédure générée.
- [ ] Documents, tableaux, médias, calendrier système et communication via connexions optionnelles. Valider chaque intégration avant exposition.
- [ ] Création d’outils sur proposition avec validation, tests et révocation. Aucune exécution de code importé automatiquement.

## P3. Souvenirs

- [x] Historique par fil, faits personnels et partagés, recherche SQLite, oubli manuel, remplacement et liste éditable.
- [ ] Souvenirs de projet et de relation, provenance, accès par Dood, réutilisation volontaire des procédures.
- [ ] Conversation temporaire sans historique durable ni rappel, avec indicateur visible.
- [ ] Recherche sémantique locale facultative, consolidation en arrière-plan, contradictions, décroissance contrôlée des souvenirs et renforcement des faits réellement utilisés. Prévoir des tests de pertinence, de suppression et de séparation.
- [ ] Partage ponctuel d’un souvenir entre deux Doods avec accord de l’utilisateur.

## P4. Développement

- [ ] Protéger les modifications concurrentes, journaliser les sauvegardes et vérifier l’état actuel avant annulation, même après relance.
- [ ] Proposer un espace Git isolé par mission. Montrer les fichiers modifiés, le diff, les tests et la compilation. Protéger les changements humains et ne jamais publier automatiquement.
- [ ] Tester deux Doods en parallèle dans deux espaces, la revue sur le même état, la fusion contrôlée et le nettoyage des branches.
- [ ] Évaluer ACP comme intégration facultative pour l’éditeur et les agents externes. Garder le développement utilisable sans abonnement ni agent externe.

## P5. Missions et collaboration

- [x] Planning par Dood et par groupe, avatars, filtres, zoom continu de six heures à trente jours, navigation à la date et déplacement des missions avec validation.
- [x] Planifier depuis le fil et le planning, répéter, suspendre, décaler ou ignorer une occurrence. Suivre la fin réelle, même après 90 secondes. Détecter les interruptions sans rejouer les actions.
- [ ] Réveil après veille prolongée sur Mac réel, historique des exceptions, autres fuseaux horaires et périodes silencieuses.

- [ ] Déduire l’état de la mission des événements réels. Reprendre après coupure uniquement si les effets précédents sont connus. Conserver les validations en attente et éviter les doubles exécutions.
- [x] Routines sur URL, fichier et minuterie. Délégation entre Doods et notifications par fil.
- [ ] Tester les demandes en langage naturel avec chaque fournisseur et ajouter les seuils d’importance.
- [ ] Réunir des avis indépendants, une critique et une synthèse à la demande, sans rôle permanent ni coût systématique.
- [ ] Connexions MCP facultatives par Dood, catalogue différé et validation des appels. Commencer par les processus locaux. HTTP authentifié, gestion des consentements et connecteurs grand public ensuite.

## P6. Présence

- [ ] Trois niveaux de présence. Personnalité, posture, réactions, habitudes et rythmes individuels. Garder une option de mouvement réduit.
- [ ] Relier les outils au décor, les approbations au bord, le partage à une visite et les résultats à une réaction. Distinguer attente, essai en échec et réussite.
- [ ] Télescope pour les veilles, bibliothèque pour les souvenirs, ordinateur pour le projet, tableau pour le plan, courrier pour les résultats, calendrier pour les missions et radio pour les briefings vocaux. Garder les mêmes fonctions dans le fil.
- [ ] Préférences et relations qui évoluent avec l’usage, sous contrôle de l’utilisateur. Aucun score d’engagement ni récompense artificielle.

## P7. Partage et distribution

- [ ] Export et import local .dood avec personnalité, apparence, accessoires, décor et animaux. Valider les fichiers, prévisualiser avant adoption et attribuer une identité neuve.
- [ ] Compétences exportables séparément, lisibles et désactivées à l’import. Galerie communautaire facultative, modération et signalement avant publication.
- [ ] Simplifier le premier lancement en trois actions. Tests d’usage avec de nouveaux utilisateurs, captures anonymes, accessibilité et petits écrans.
- [ ] Vérifier signature, paquets et ressources. Préparer les portages Linux et Windows après stabilisation du protocole.
