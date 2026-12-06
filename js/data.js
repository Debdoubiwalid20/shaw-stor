const catLabels = {
  hauts: 'HAUTS',
  vestes: 'VESTES',
  bas: 'BAS',
  accessoires: 'ACCESSOIRES'
};

const PRODUCTS = [
  {
    id: 'jacket',
    name: 'Veste « Babour »',
    cat: 'vestes',
    price: 1490,
    img: 'assets/img/jacket.jpg',
    badge: 'PIÈCE MAÎTRESSE',
    stock: 12,
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    colorway: 'Noir / Crème',
    desc: 'Le cuir du clip. Blouson biker oversize en cuir grainé noir, panneaux crème sur les manches, zip asymétrique argenté. Doublure satinée, épaules larges — à porter par-dessus un hoodie.',
    details: ['Cuir de vachette pleine fleur', 'Doublure satinée', '2 poches zippées + 1 poche poitrine', 'Coupe oversize, épaules tombantes'],
    featured: true
  },
  {
    id: 'tee',
    name: 'T-shirt « Blédard »',
    cat: 'hauts',
    price: 290,
    img: 'assets/img/tee.jpg',
    badge: 'BEST-SELLER',
    stock: 46,
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    colorway: 'Écru',
    desc: 'Le mot est lâché. Jersey 240 g/m² écru, sérigraphie distressed et bateau au trait fin — le babour, celui du retour. Col côtelé, épaules tombantes. La base de toute tenue du blédard.',
    details: ['100% coton 240 g/m²', 'Sérigraphie à l\'eau', 'Coupe oversize', 'Lavage à froid, à l\'envers'],
    featured: true
  },
  {
    id: 'hoodie',
    name: 'Hoodie « Spider »',
    cat: 'hauts',
    price: 590,
    img: 'assets/img/hoodie.jpg',
    badge: 'EXCLUSIF',
    stock: 22,
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    colorway: 'Noir délavé',
    desc: 'Molleton 450 g/m² délavé, broderie araignée vert acide sur le cœur. Capuche doublée, cordons épais, poche kangourou. Le hoodie des nuits de Casa.',
    details: ['80% coton / 20% polyester', '450 g/m², brossé intérieur', 'Broderie 3D', 'Coupe boxy'],
    featured: true
  },
  {
    id: 'jersey',
    name: 'Jersey « 212 »',
    cat: 'hauts',
    price: 390,
    img: 'assets/img/jersey.jpg',
    badge: 'ÉDITION LIMITÉE',
    stock: 28,
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    colorway: 'Vert / Rubis',
    desc: 'Mesh rétro inspiré des maillots de quartier. Vert profond, liserés rubis, « 212 » floqué poitrine. Col V, coupe oversize — pour les jours de match et tous les autres.',
    details: ['Mesh polyester respirant', 'Floquage « 212 »', 'Col V côtelé', 'Coupe oversize'],
    featured: true
  },
  {
    id: 'cargo',
    name: 'Cargo « Sahara »',
    cat: 'bas',
    price: 490,
    img: 'assets/img/cargo.jpg',
    badge: null,
    stock: 16,
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    colorway: 'Sable',
    desc: 'Twill de coton sable, poches cargo profondes, sangles de serrage, chevilles élastiques. Une coupe ample qui tombe juste sur la sneaker.',
    details: ['100% coton twill', '6 poches', 'Sangles réglables', 'Chevilles élastiques']
  },
  {
    id: 'balaclava',
    name: 'Cagoule « Masque »',
    cat: 'accessoires',
    price: 190,
    img: 'assets/img/balaclava.jpg',
    badge: 'NOUVEAU',
    stock: 9,
    sizes: ['TU'],
    colorway: 'Noir',
    desc: 'Maille côtelée épaisse, une seule ouverture. S\'ajuste à toutes les têtes. L\'anonymat, c\'est un style.',
    details: ['100% acrylique', 'Taille unique', 'Lavage main']
  },
  {
    id: 'cap',
    name: 'Casquette « Bléd »',
    cat: 'accessoires',
    price: 180,
    img: 'assets/img/cap.jpg',
    badge: null,
    stock: 21,
    sizes: ['TU'],
    colorway: 'Écru',
    desc: 'Laine écru, araignée brodée noir. Six pans, visière courbée, bande ajustable. La pièce qui finit la tenue.',
    details: ['100% laine', 'Broderie', 'Taille unique ajustable']
  },
  {
    id: 'shades',
    name: 'Lunettes « Nar »',
    cat: 'accessoires',
    price: 240,
    img: 'assets/img/shades.jpg',
    badge: 'ICÔNE',
    stock: 14,
    sizes: ['TU'],
    colorway: 'Noir',
    desc: 'Monture métal rectangulaire, verres fumés. Silhouette 90s, branches fines. À porter même la nuit — comme dans le clip.',
    details: ['Monture métal', 'Verres UV400', 'Étui rigide inclus']
  }
];
