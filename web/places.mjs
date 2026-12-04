// Additional city-centre coordinates adapted from GeoNames (CC BY 4.0).
export const places = [
  ['vancouver','Vancouver, BC',49.2827,-123.1207,'America/Vancouver'],
  ['langley','Langley, BC',49.1044,-122.6607,'America/Vancouver'],
  ['sydney','Sydney, NS',46.1368,-60.1942,'America/Halifax'],
  ['victoria','Victoria, BC',48.4284,-123.3656,'America/Vancouver','British Columbia'],
  ['edmonton','Edmonton, AB',53.55014,-113.46871,'America/Edmonton','Alberta'],
  ['regina','Regina, SK',50.45008,-104.6178,'America/Regina','Saskatchewan'],
  ['winnipeg','Winnipeg, MB',49.8844,-97.14704,'America/Winnipeg','Manitoba'],
  ['toronto','Toronto, ON',43.65333,-79.38389,'America/Toronto','Ontario'],
  ['quebec','Québec, QC',46.81228,-71.21454,'America/Toronto','Quebec'],
  ['fredericton','Fredericton, NB',45.94541,-66.66558,'America/Moncton','New Brunswick'],
  ['halifax','Halifax, NS',44.6488,-63.5752,'America/Halifax','Nova Scotia'],
  ['charlottetown','Charlottetown, PE',46.23459,-63.1256,'America/Halifax','Prince Edward Island'],
  ['st-johns','St. John’s, NL',47.56494,-52.70931,'America/St_Johns','Newfoundland and Labrador'],
  ['whitehorse','Whitehorse, YT',60.71611,-135.05375,'America/Whitehorse','Yukon'],
  ['yellowknife','Yellowknife, NT',62.45411,-114.37248,'America/Yellowknife','Northwest Territories'],
  ['iqaluit','Iqaluit, NU',63.74697,-68.51727,'America/Iqaluit','Nunavut'],
].map(([id, name, lat, lon, zone, region]) => ({id, name, lat, lon, zone, region}));
