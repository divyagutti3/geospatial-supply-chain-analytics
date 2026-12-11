# ==================================================
# 03 - Transportation Infrastructure
# Source: U.S. Census Bureau TIGER/Line 2024
# ==================================================

source("scripts/01_setup.R")

# Import study area boundaries

dfw_tracts <- st_read(
  "data/processed/dfw_tracts.geojson",
  quiet = TRUE
)

# Project the study area into UTM Zone 14N

study_area <- dfw_tracts |>
  st_transform(analysis_crs) |>
  st_union()

# Create a 10-mile buffer around the study area

buffered_area <- st_buffer(
  study_area,
  dist = 16093.44
)

# Retrieve primary road network

primary_roads <- tigris::primary_roads(
  year = data_year,
  class = "sf",
  filter_by = st_transform(
    buffered_area,
    web_crs
  )
)

# Clip roads to the buffered study area

dfw_roads <- primary_roads |>
  st_transform(analysis_crs) |>
  st_filter(buffered_area) |>
  st_intersection(buffered_area)

# Retain valid line geometries

dfw_roads <- dfw_roads[
  st_geometry_type(dfw_roads) %in%
    c("LINESTRING", "MULTILINESTRING"),
]

dfw_roads <- dfw_roads[
  !st_is_empty(dfw_roads),
]

message("Transportation network collected.")


# Validate transportation data

print(
  paste("Total road segments:", nrow(dfw_roads))
)

print(
  table(dfw_roads$MTFCC)
)

print(
  paste(
    "Missing geometries:",
    sum(is.na(st_geometry(dfw_roads)))
  )
)

# Calculate road segment lengths in miles

dfw_roads <- dfw_roads |>
  mutate(
    length_miles = as.numeric(
      st_length(geometry)
    ) / 1609.344
  )

# Export geographic data for the web application

dfw_roads_web <- st_transform(
  dfw_roads,
  web_crs
)

st_write(
  dfw_roads_web,
  "data/processed/dfw_primary_roads.geojson",
  delete_dsn = TRUE,
  quiet = TRUE
)

message("Transportation dataset exported successfully.")

# Import demographic data

dfw_demographics <- st_read(
  "data/processed/dfw_demographics.geojson",
  quiet = TRUE
)

# Population density palette

pop_palette <- colorQuantile(
  palette = "Blues",
  domain = dfw_demographics$population_density,
  n = 5,
  na.color = "#cccccc"
)

# County boundaries

county_boundaries <- dfw_demographics |>
  group_by(county_name) |>
  summarise()

# Interactive transportation map

transportation_map <- leaflet() |>
  
  addTiles(group = "Street map") |>
  
  addProviderTiles(
    providers$Esri.WorldImagery,
    group = "Satellite imagery"
  ) |>
  
  addPolygons(
    data = dfw_demographics,
    fillColor = ~pop_palette(population_density),
    color = "#ffffff",
    weight = 0.3,
    fillOpacity = 0.6,
    group = "Population density"
  ) |>
  
  addPolygons(
    data = county_boundaries,
    color = "#334155",
    weight = 2,
    fill = FALSE,
    group = "County boundaries",
    label = ~county_name
  ) |>
  
  addPolylines(
    data = dfw_roads_web,
    color = "#e67e22",
    weight = 3,
    opacity = 0.9,
    group = "Primary highways",
    popup = ~paste0(
      "<b>Highway:</b> ", FULLNAME,
      "<br><b>Segment length:</b> ",
      round(length_miles, 2), " miles"
    )
  ) |>
  
  addLegend(
    pal = pop_palette,
    values = dfw_demographics$population_density,
    title = "Population per sq. mile",
    position = "bottomright",
    group = "Population density"
  ) |>
  
  addLegend(
    colors = "#e67e22",
    labels = "Primary highways",
    position = "bottomleft",
    group = "Primary highways"
  ) |>
  
  addLayersControl(
    baseGroups = c(
      "Street map",
      "Satellite imagery"
    ),
    overlayGroups = c(
      "Population density",
      "County boundaries",
      "Primary highways"
    ),
    options = layersControlOptions(
      collapsed = FALSE
    )
  ) |>
  
  hideGroup("Satellite imagery") |>
  
  addScaleBar(position = "bottomleft") |>
  
  setView(
    lng = -96.97,
    lat = 32.95,
    zoom = 9
  )

transportation_map

htmlwidgets::saveWidget(
  transportation_map,
  file = "output/maps/dfw_transportation.html",
  selfcontained = TRUE
)

message("Interactive transportation map saved.")