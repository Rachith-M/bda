# Globe geography

> Historical. The globe and `globeGeography.ts` were removed in ADR-044.

The globe is a geographic perspective of the configured domestic route sample.
It does not add international collection, overseas observations, flights in
progress, terrain or weather data. Availability and fares come from the existing
dashboard response. Animated beads illustrate connections, not aircraft positions.

`frontend/src/globeGeography.ts` contains two public-domain datasets retrieved
8 October 2026:

- Natural Earth 110m land polygons, from the
  [maintainer's GeoJSON](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_land.geojson).
  Coordinates are rounded to two decimal places; polygon rings and holes are
  retained. The asset contains 127 polygons and is used only as a globe land mask.
  [Natural Earth terms](https://www.naturalearthdata.com/about/terms-of-use/)
  permit redistribution and modification.
- DEL, BOM, BLR, HYD and CCU airport coordinates from
  [OurAirports data](https://davidmegginson.github.io/ourairports-data/airports.csv).
  Only the five large-airport records needed by the current sample are included.
  See the [publisher's data page](https://ourairports.com/data/) for its
  public-domain policy. These are geographic positions, distinct from the
  reference-calibrated coordinates used by the India schematic.

The small bundled asset requires no runtime external geographic request. A
future route with an unknown airport remains in the route controls and records;
the globe omits its line until a verified geographic position is added. Never
substitute schematic coordinates as longitude/latitude. International coverage
requires its own approved sources, route configuration and methodology before
real international observations can be displayed. The current globe control
changes perspective, not the domestic research scope or API parameters.

The India atlas and 2D map retain the user-supplied outline. The coarser world
coastline does not replace the detailed reference India geometry or prescribe
administrative borders.
