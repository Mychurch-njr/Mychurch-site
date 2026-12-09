# MYCHURCH — site web

Site public de MYCHURCH : recherche des lieux de culte, carte, fiches, branches, événements, avis et
proposition de nouveaux lieux. Construit avec Next.js 14 et relié à la base Supabase (PostgreSQL + PostGIS).

## Pages

| Adresse | Contenu |
| --- | --- |
| `/` | Accueil, barre de recherche, lieux de Kinshasa |
| `/recherche` | Recherche par texte, commune, religion et rayon ; bouton « Autour de moi » ; carte OpenStreetMap |
| `/lieu/[id]` | Fiche : statut de vérification, adresse, horaires, itinéraire, branches, événements, avis |
| `/proposer` | Formulaire « Proposer un lieu » (enregistré dans la table `propositions`) |
| `/a-propos` | Neutralité, données personnelles, publicité |
| `/connexion` | Connexion, inscription, lien par e-mail (Supabase Auth) |
| `/compte` | Mon compte : lieux suivis, accès à l'espace responsable |
| `/espace-responsable` | Le responsable modifie son lieu et gère ses événements |
| `/contact`, `/confidentialite`, `/conditions` | Contact et pages légales (versions provisoires) |

Sur la fiche d'un lieu : bouton « Suivre », « Partager » et formulaire d'avis (publié après modération).

## 1. Préparer la base Supabase

1. Si ce n'est pas déjà fait, exécutez `sql/001-base-de-donnees.sql` dans **SQL Editor**.
2. Exécutez ensuite `sql/002-fonctions-site.sql` (vue `lieux_publics`, fonction `rechercher_lieux`, sécurité).
   Puis `sql/003-comptes-et-espace-responsable.sql` (comptes, avis, espace responsable, contact).
3. Ajoutez quelques lieux avec leur position (`st_makepoint(longitude, latitude)::geography`) et le statut
   `verifie` ou `en_attente` : seuls ces deux statuts apparaissent sur le site.

## 2. Mettre le code sur GitHub

Créez un dépôt vide nommé `mychurch-site` sur github.com, puis déposez-y le contenu de ce dossier.

## 3. Mettre en ligne avec Vercel

1. Sur vercel.com, connectez-vous avec votre compte GitHub.
2. **Add New → Project**, choisissez le dépôt `mychurch-site`, puis **Import**.
3. Dans **Environment Variables**, ajoutez les deux valeurs trouvées dans Supabase,
   **Project Settings → API** :
   - `NEXT_PUBLIC_SUPABASE_URL` = l'adresse du projet (Project URL)
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = la clé publique `anon`
4. **Deploy**. Vercel donne une adresse en `.vercel.app` ; un nom de domaine (par ex. `mychurch.cd`)
   se branche ensuite dans **Settings → Domains**.

La clé `anon` peut être publique : ce sont les règles de sécurité de la base qui protègent les données.
Ne mettez jamais la clé `service_role` dans le site.

## 4. Travailler sur l'ordinateur (facultatif)

```
npm install
cp .env.example .env.local   # puis remplir les deux valeurs
npm run dev                  # http://localhost:3000
```

## À venir

- Connexion par SMS, Google et Apple
- Tableaux de bord d'administration (4 niveaux) et modération des avis
- Traductions anglais, lingala, arabe
- Fournisseur de tuiles de carte dédié quand le trafic augmentera
