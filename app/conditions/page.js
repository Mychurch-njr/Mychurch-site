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
    </div>
  );
}
