/** Papers, reports and official pages the lab leans on, and how closely each was read. */
export type ReadDepth = "full" | "abstract" | "secondary";

export const READ_DEPTH: Record<ReadDepth, string> = {
  full: "Read in full text",
  abstract: "Read as an abstract only",
  secondary: "Known from other accounts, not read directly",
};

export interface Publication {
  id: string;
  cite: string;
  title: string;
  year: number;
  url: string;
  read: ReadDepth;
}

const PUBLICATIONS_LIST: Publication[] = [
  { id: "dep-2014", cite: "NYC Department of Environmental Protection", title: "Post-construction monitoring report: green infrastructure neighborhood demonstration areas", year: 2014, url: "https://www.nyc.gov/assets/dep/downloads/pdf/water/stormwater/green-infrastructure/post-construction-monitoring-report-gi-neighborhood-demonstration-areas.pdf", read: "full" },
  { id: "dep-pilot", cite: "NYC Department of Environmental Protection", title: "2012 Green Infrastructure Pilot Monitoring Report", year: 2013, url: "https://www.nyc.gov/assets/dep/downloads/pdf/water/stormwater/green-infrastructure/2012-green-infrastructure-pilot-monitoring-report.pdf", read: "full" },
  { id: "carson-2013", cite: "Carson and others, Environmental Research Letters", title: "Hydrological performance of extensive green roofs in New York City: observations and multi-year modeling", year: 2013, url: "https://doi.org/10.1088/1748-9326/8/2/024036", read: "full" },
  { id: "ziter-2019", cite: "Ziter and others, PNAS", title: "Scale-dependent interactions between tree canopy cover and impervious surfaces reduce daytime urban heat during summer", year: 2019, url: "https://doi.org/10.1073/pnas.1817561116", read: "abstract" },
  { id: "vos-2013", cite: "Vos and others, Environmental Pollution", title: "Improving local air quality in cities: to tree or not to tree?", year: 2013, url: "https://doi.org/10.1016/j.envpol.2012.10.021", read: "abstract" },
  { id: "south-2018", cite: "South and others, JAMA Network Open", title: "Effect of greening vacant land on mental health of community-dwelling adults", year: 2018, url: "https://doi.org/10.1001/jamanetworkopen.2018.0298", read: "abstract" },
  { id: "anguelovski-2022", cite: "Anguelovski and others, Nature Communications", title: "Green gentrification in European and North American cities", year: 2022, url: "https://doi.org/10.1038/s41467-022-31572-1", read: "abstract" },
  { id: "black-2020", cite: "Black and Richards, Landscape and Urban Planning", title: "Eco-gentrification and who benefits from urban green amenities: NYC's High Line", year: 2020, url: "https://doi.org/10.1016/j.landurbplan.2020.103900", read: "secondary" },
  { id: "gaffin-2012", cite: "Gaffin and others, Environmental Research Letters", title: "Bright is the new black: multi-year performance of high-albedo roofs in an urban climate", year: 2012, url: "https://doi.org/10.1088/1748-9326/7/1/014029", read: "full" },
  { id: "aceee-2022", cite: "Yancey, Stigge and Hinge, ACEEE Summer Study", title: "High rise, low carbon: office deep retrofit profiles", year: 2022, url: "https://www.aceee.org/wp-content/uploads/2026/10/high-rise-low-carbon-office-deep-retrofit.pdf", read: "full" },
  { id: "beca-1990", cite: "Greely, Harris and Hatcher, ACEEE Summer Study", title: "Measured energy savings and cost-effectiveness of conservation retrofits in commercial buildings", year: 1990, url: "https://www.aceee.org/files/proceedings/1990/data/papers/SS90_Panel3_Paper13.pdf", read: "full" },
  { id: "kontokosta-2020", cite: "Kontokosta and others, Nature Energy", title: "The impact of mandatory energy audits on building energy use", year: 2020, url: "https://doi.org/10.1038/s41560-020-0589-6", read: "abstract" },
  { id: "fowlie-2018", cite: "Fowlie, Greenstone and Wolfram, Quarterly Journal of Economics", title: "Do energy efficiency investments deliver? Evidence from the Weatherization Assistance Program", year: 2018, url: "https://doi.org/10.1093/qje/qjy005", read: "abstract" },
  { id: "npcc4", cite: "Braneon and others, New York City Panel on Climate Change", title: "NPCC4: New York City climate risk information 2022, observations and projections", year: 2024, url: "https://doi.org/10.1111/nyas.15116", read: "full" },
  { id: "noaa-battery", cite: "NOAA Tides and Currents", title: "The Battery, station 8518750: verified high waters and datums", year: 2012, url: "https://tidesandcurrents.noaa.gov/stationhome.html?id=8518750", read: "full" },
  { id: "arcadis-2021", cite: "Arcadis for NYC, draft memo", title: "Financial District and Seaport: on-land flood defense", year: 2021, url: "https://www.nyc.gov/assets/lmcr/downloads/pdf/fidi-seaport-on-land-memo.pdf", read: "full" },
  { id: "mta-access", cite: "Metropolitan Transportation Authority", title: "Station accessibility settlement: 95% of stations by 2055", year: 2022, url: "https://www.mta.info/accessibility/ada-settlement-notice", read: "secondary" },
  { id: "tr55", cite: "USDA Soil Conservation Service", title: "TR-55: Urban Hydrology for Small Watersheds", year: 1986, url: "https://www.nrcs.usda.gov/", read: "full" },
  { id: "drr-limits", cite: "Dynamic Resonance Rooting", title: "DRR_LIMITATIONS.md", year: 2026, url: "https://github.com/topherchris420/dynamic-resonance-rooting/blob/main/DRR_LIMITATIONS.md", read: "full" },
];

export const PUBLICATIONS: Record<string, Publication> = Object.fromEntries(PUBLICATIONS_LIST.map((p) => [p.id, p]));
