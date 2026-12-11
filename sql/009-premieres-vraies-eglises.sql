-- MYCHURCH : premières vraies églises (sources publiques), toutes « en attente de vérification »
-- Pas de position GPS pour l'instant : elles apparaissent dans la recherche, mais pas encore sur la carte.
-- Le script peut être relancé sans créer de doublons.

insert into lieux (nom, religion_id, confession, denomination, ville, commune, quartier, avenue, telephone, presentation, statut)
select 'Archidiocèse de Kinshasa', 'chr', 'Catholicisme', 'Église catholique', 'Kinshasa', 'Limete', 'Mososo', '2, avenue de l’Université', '(081) 438 76 05', 'Siège de l’archidiocèse. Responsable : Cardinal Fridolin Ambongo Besungu. Informations issues de sources publiques, à confirmer par l’église.', 'en_attente'
where not exists (select 1 from lieux where nom = 'Archidiocèse de Kinshasa');

insert into lieux (nom, religion_id, confession, denomination, ville, commune, quartier, avenue, telephone, presentation, statut)
select 'Archidiocèse de Bukavu', 'chr', 'Catholicisme', 'Église catholique', 'Bukavu', null, null, 'Archevêché, avenue Mbaki 18 (B.P. 3324)', null, 'Siège de l’archidiocèse. Responsable : Mgr François-Xavier Maroy Rusengo. Informations issues de sources publiques, à confirmer par l’église.', 'en_attente'
where not exists (select 1 from lieux where nom = 'Archidiocèse de Bukavu');

insert into lieux (nom, religion_id, confession, denomination, ville, commune, quartier, avenue, telephone, presentation, statut)
select 'Archidiocèse de Kisangani', 'chr', 'Catholicisme', 'Église catholique', 'Kisangani', null, null, 'B.P. 505', '+243 815 095 774', 'Siège de l’archidiocèse. Responsable : Mgr Marcel Utembi. Informations issues de sources publiques, à confirmer par l’église.', 'en_attente'
where not exists (select 1 from lieux where nom = 'Archidiocèse de Kisangani');

insert into lieux (nom, religion_id, confession, denomination, ville, commune, quartier, avenue, telephone, presentation, statut)
select 'Archidiocèse de Lubumbashi', 'chr', 'Catholicisme', 'Église catholique', 'Lubumbashi', null, null, 'B.P. 72', '+243 813 182 799', 'Siège de l’archidiocèse. Responsable : Mgr Jean-Pierre Tafunga. Informations issues de sources publiques, à confirmer par l’église.', 'en_attente'
where not exists (select 1 from lieux where nom = 'Archidiocèse de Lubumbashi');

insert into lieux (nom, religion_id, confession, denomination, ville, commune, quartier, avenue, telephone, presentation, statut)
select 'Église Apostolique Africaine au Congo (EAAC), temple Chemin du Salut', 'chr', 'Apostolique', 'Église apostolique', 'Kinshasa', 'Mont-Ngafula', 'Kindele', '54, avenue Banquette', null, 'Temple Chemin du Salut de l’Église Apostolique Africaine au Congo. Informations issues de sources publiques, à confirmer par l’église.', 'en_attente'
where not exists (select 1 from lieux where nom = 'Église Apostolique Africaine au Congo (EAAC), temple Chemin du Salut');

insert into lieux (nom, religion_id, confession, denomination, ville, commune, quartier, avenue, telephone, presentation, statut)
select 'Église néo-apostolique RDC Ouest', 'chr', 'Apostolique', 'Église néo-apostolique', 'Kinshasa', 'Limete', null, '18e rue Limete, n° 11', null, 'Église néo-apostolique, district RDC Ouest. Informations issues de sources publiques, à confirmer par l’église.', 'en_attente'
where not exists (select 1 from lieux where nom = 'Église néo-apostolique RDC Ouest');

insert into lieux (nom, religion_id, confession, denomination, ville, commune, quartier, avenue, telephone, presentation, statut)
select 'Église Ciel-Ouvert', 'chr', 'Apostolique', 'Église apostolique', 'Kinshasa', 'Mont-Ngafula', 'Mobutu', '5, avenue Mandiangu', null, 'Informations issues de sources publiques, à confirmer par l’église.', 'en_attente'
where not exists (select 1 from lieux where nom = 'Église Ciel-Ouvert');

insert into lieux (nom, religion_id, confession, denomination, ville, commune, quartier, avenue, telephone, presentation, statut)
select 'Église Apostolique Merra', 'chr', 'Apostolique', 'Église apostolique', 'Kinshasa', 'Mont-Ngafula', null, 'Route N-25', null, 'Informations issues de sources publiques, à confirmer par l’église.', 'en_attente'
where not exists (select 1 from lieux where nom = 'Église Apostolique Merra');

insert into lieux (nom, religion_id, confession, denomination, ville, commune, quartier, avenue, telephone, presentation, statut)
select 'Église de Réveil du Congo (ERC), siège', 'chr', 'Protestantisme', 'Réveil', 'Kinshasa', 'Kasa-Vubu', null, 'n° 10, avenue Kanda Kanda', '+243 835 551 474, +243 816 232 182', 'Siège de l’Église de Réveil du Congo. Responsable : Archevêque Évariste Ejiba Yamapia. Informations issues de sources publiques, à confirmer par l’église.', 'en_attente'
where not exists (select 1 from lieux where nom = 'Église de Réveil du Congo (ERC), siège');

insert into lieux (nom, religion_id, confession, denomination, ville, commune, quartier, avenue, telephone, presentation, statut)
select 'Église de Réveil du Congo (ERC), bureau', 'chr', 'Protestantisme', 'Réveil', 'Kinshasa', 'Gombe', null, 'n° 3, avenue du Marché, boulevard du 30 juin', null, 'Bureau de l’Église de Réveil du Congo. Informations issues de sources publiques, à confirmer par l’église.', 'en_attente'
where not exists (select 1 from lieux where nom = 'Église de Réveil du Congo (ERC), bureau');

