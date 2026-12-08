/**
 * Charities the 5% Do Good ShIFt donation has supported. Shared by the live
 * Our Impact page and the Results & Impact redesign, so a new charity is
 * added once.
 */
export interface Charity {
  name: string;
  href: string;
  /** Own icon in public/, for sites with no favicon. */
  icon?: string;
}

export function charityIcon(c: Charity, size = 64): string {
  return c.icon ?? `https://www.google.com/s2/favicons?domain=${new URL(c.href).hostname}&sz=${size}`;
}

export const CHARITIES: Charity[] = [
  { name: "Toastmasters International", href: "https://www.toastmasters.org/" },
  { name: "Junior League of Phoenix", href: "https://www.jlp.org/" },
  { name: "The Funding Studio", href: "http://thefundingstudio.org/" },
  { name: "World Wildlife Fund", href: "https://www.worldwildlife.org/" },
  { name: "City of Hope", href: "https://www.cityofhope.org/" },
  { name: "A Stepping Stone Foundation", href: "https://asteppingstone.org/" },
  { name: "AZ Center for the Blind & Visually Impaired", href: "https://www.acbvi.org/" },
  { name: "St. Jude Children's Research Hospital", href: "https://www.stjude.org/" },
  { name: "Wounded Warrior Project", href: "https://www.woundedwarriorproject.org/" },
  { name: "Dr. Lorna Breen Foundation", href: "https://drlornabreen.org/donate/" },
  { name: "Brock Strong Foundation", href: "https://www.brockstrongfoundation.com/" },
  { name: "Girls, Inc", href: "https://girlsinc.org/" },
  { name: "Sandy Hook Promise", href: "https://www.sandyhookpromise.org/" },
  { name: "American Cancer Society", href: "https://www.cancer.org/" },
  { name: "Girl Scouts of America", href: "https://www.girlscouts.org/" },
  { name: "Pasadena Humane Society", href: "https://pasadenahumane.org/" },
  { name: "Feeding America", href: "https://www.feedingamerica.org/" },
  { name: "Samaritan's Purse", href: "https://www.samaritanspurse.org/" },
  { name: "Special Olympics", href: "https://www.specialolympics.org/" },
  { name: "Down Syndrome Alliance of the Midlands", href: "https://www.dsamidlands.org/" },
  { name: "Heart Heroes", href: "https://heartheroes.org/" },
  { name: "Christopher Bremer Foundation", href: "https://www.chrisbremerfoundation.org/" },
  { name: "Warrior Beach Retreat", href: "https://warriorbeachretreat.org/" },
  { name: "Blood Cancer United", href: "https://bloodcancerunited.org/" },
  { name: "Dress for Success", href: "https://dressforsuccess.org/" },
  { name: "Wreaths Across America", href: "https://www.wreathsacrossamerica.org/" },
  { name: "Girls on the Run", href: "https://www.girlsontherun.org/" },
  { name: "Blood Cancer NZ", href: "https://www.bloodcancer.org.nz/" },
  { name: "Alzheimer's Association", href: "https://act.alz.org/" },
  { name: "One N Ten", href: "https://onenten.org/" },
  { name: "Samaritan", href: "https://www.samaritannj.org/", icon: "/charity-icons/samaritan.png" },
  { name: "Colorectal Cancer Alliance", href: "http://www.colorectalcancer.org/" },
];
