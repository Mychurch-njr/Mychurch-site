import Link from 'next/link';

export const metadata = { title: 'Conditions d’utilisation · MYCHURCH Kongo' };

export default function Conditions() {
  return (
    <div className="conteneur section" style={{ maxWidth: 760, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h1 style={{ fontSize: 30 }}>Conditions d’utilisation</h1>
      <p className="discret" style={{ margin: 0 }}>Version provisoire de lancement, à valider avec un juriste.</p>
      <h2 style={{ fontSize: 20 }}>Un service ouvert à tous</h2>
      <p style={{ margin: 0 }}>MYCHURCH Kongo référence des églises et lieux de culte chrétiens, toutes dénominations confondues, sans les classer ni les hiérarchiser.</p>
      <h2 style={{ fontSize: 20 }}>Le badge « Vérifié »</h2>
      <p style={{ margin: 0 }}>Il confirme que les informations du lieu ont été contrôlées. Ce n’est pas une reconnaissance religieuse ou théologique.</p>
      <h2 style={{ fontSize: 20 }}>Avis et propositions</h2>
      <p style={{ margin: 0 }}>Les avis doivent être respectueux, honnêtes et ne pas viser une dénomination ou des personnes. Ils sont modérés avant publication. Les informations proposées sont vérifiées avant d’apparaître.</p>
      <h2 style={{ fontSize: 20 }}>Responsabilité</h2>
      <p style={{ margin: 0 }}>Les horaires et coordonnées sont fournis par les responsables des lieux. Nous les vérifions, mais ils peuvent changer : confirmez auprès du lieu avant de vous déplacer.</p>
      <h2 id="paiements" style={{ fontSize: 20 }}>Paiements et remboursements</h2>
      <p style={{ margin: 0 }}>Les paiements (abonnement responsable, annonces d’église, publicités, mise en avant d’une église, publications sponsorisées) se font par Mobile Money via notre partenaire WezaPay. MYCHURCH Kongo ne voit ni ne conserve votre numéro ni votre code secret. Les prix affichés au moment du paiement s’appliquent. Un paiement donne droit à l’effet décrit sur l’écran de paiement (publication, durée de mise en avant, durée d’abonnement).</p>
      <h3 id="remboursement" style={{ fontSize: 17, margin: 0 }}>Règle de remboursement</h3>
      <ul style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <li><strong>Remboursement intégral</strong> en cas de double paiement, d’erreur technique (vous avez payé mais le service n’a pas été activé) ou de service que nous n’avons pas pu fournir.</li>
        <li><strong>Publicité</strong> : remboursée en entier si elle est refusée par la modération avant sa diffusion, sauf contenu frauduleux ou volontairement contraire aux règles. Une publicité déjà diffusée n’est pas remboursée.</li>
        <li><strong>Annonce d’église, publication sponsorisée, mise en avant d’une église</strong> : non remboursables une fois publiées ou activées. Si le contenu est retiré par erreur de notre part, la durée perdue est remboursée ou prolongée.</li>
        <li><strong>Abonnement responsable</strong> : non remboursable une fois activé. Il ne se renouvelle pas automatiquement : vous ne serez jamais débité sans votre action.</li>
        <li><strong>Contenu retiré pour non-respect des règles</strong> de MYCHURCH Kongo : aucun remboursement.</li>
      </ul>
      <p style={{ margin: 0 }}>Pour demander un remboursement, <Link href="/contact">contactez-nous</Link> dans les 7 jours suivant le paiement, en indiquant la référence de paiement et le numéro Mobile Money utilisé. Nous répondons sous 7 jours ouvrables. Le remboursement est versé sur le même numéro Mobile Money. Les frais prélevés par l’opérateur ou par WezaPay ne sont remboursés que si l’erreur vient de nous.</p>
    </div>
  );
}
