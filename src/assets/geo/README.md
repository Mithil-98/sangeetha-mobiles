# Geographic data

`countries-110m.json` is copied unchanged from the npm package
[`world-atlas@2.0.2`](https://github.com/topojson/world-atlas)
(Copyright 2013–2019 Michael Bostock, ISC licence). It is derived from
[Natural Earth](https://www.naturalearthdata.com/) 1:110m data, which is in
the public domain.

It is bundled with the app and painted into the 3D globe's textures in the
browser (land from its `land` object, borders from the arcs its `countries`
share), so the store locator makes no requests to map tile servers or CDNs.

`india-states-10m.json` holds India's states and union territories, cut
from Natural Earth's public-domain 1:10m admin-1 data
(`ne_10m_admin_1_states_provinces`, via
[`nvkelso/natural-earth-vector`](https://github.com/nvkelso/natural-earth-vector)),
converted to TopoJSON and simplified with `topojson-server` and
`topojson-simplify` (`geo2topo | toposimplify -s 3e-6 | topoquantize 1e4`).
Only the lines between two states are drawn.

Border lines (country and state) are left out across the disputed Kashmir region (roughly
72–81° E, 32–37.5° N), where any single line would take a side. Coastlines
and store data are unaffected.

The globe's night lights are a procedural sketch round approximate public
city-centre coordinates of large metro areas: they are decoration, not data.
