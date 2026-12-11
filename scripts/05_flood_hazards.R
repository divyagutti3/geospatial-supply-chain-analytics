# ==================================================
# 05 - Flood Hazard Screening
# Source: FEMA National Flood Hazard Layer
# ==================================================

source("scripts/01_setup.R")

candidate_sites <- st_read(
  "data/processed/candidate_sites.geojson",
  quiet = TRUE
) |>
  st_transform(web_crs)

# Define geographic extent

bbox <- st_bbox(candidate_sites)

print(bbox)
print(nrow(candidate_sites))
# FEMA National Flood Hazard Layer

fema_url <- paste0(
  "https://hazards.fema.gov/arcgis/rest/",
  "services/public/NFHL/MapServer/28/query"
)

# Function to retrieve flood classification

get_flood_status <- function(lon, lat) {
  
  tryCatch({
    
    result <- request(fema_url) |>
      req_url_query(
        f = "json",
        where = "1=1",
        geometry = paste(lon, lat, sep = ","),
        geometryType = "esriGeometryPoint",
        inSR = 4326,
        spatialRel = "esriSpatialRelIntersects",
        outFields = "FLD_ZONE,SFHA_TF",
        returnGeometry = "false"
      ) |>
      req_timeout(30) |>
      req_perform() |>
      resp_body_json()
    
    if (!is.null(result$error)) {
      return("Unknown")
    }
    
    features <- result$features
    
    if (length(features) == 0) {
      return("Unknown")
    }
    
    flags <- vapply(
      features,
      function(x) {
        flag <- x$attributes$SFHA_TF
        if (is.null(flag)) NA_character_ else flag
      },
      character(1)
    )
    
    if (any(flags == "T", na.rm = TRUE)) {
      return("Within SFHA")
    }
    
    if (all(!is.na(flags) & flags == "F")) {
      return("Outside SFHA")
    }
    
    return("Unknown")
    
  }, error = function(e) {
    return("Unknown")
  })
}

#Testing
test_results <- mapply(
  get_flood_status,
  candidate_sites$longitude[1:5],
  candidate_sites$latitude[1:5]
)

print(test_results)

# Initialize flood classifications

candidate_sites$flood_status <- NA_character_

# Retrieve flood classifications

for (i in seq_len(nrow(candidate_sites))) {
  
  candidate_sites$flood_status[i] <-
    get_flood_status(
      candidate_sites$longitude[i],
      candidate_sites$latitude[i]
    )
  
  if (i %% 20 == 0 || i == nrow(candidate_sites)) {
    
    message(
      "Processed ", i,
      " of ", nrow(candidate_sites),
      " candidate locations"
    )
    
    # Save intermediate results
    
    candidate_sites |>
      st_drop_geometry() |>
      select(site_id, flood_status) |>
      write_csv(
        "data/raw/flood_query_checkpoint.csv"
      )
  }
  
  Sys.sleep(0.1)
}

# Summarize classifications

print(table(candidate_sites$flood_status))

st_write(
  candidate_sites,
  "data/processed/candidate_sites_flood.geojson",
  delete_dsn = TRUE,
  quiet = TRUE
)

candidate_sites |>
  st_drop_geometry() |>
  write_csv(
    "output/tables/candidate_flood_status.csv"
  )

message("Flood hazard screening complete.")
flood_palette <- colorFactor(
  palette = c(
    "#dc2626",
    "#16a34a",
    "#94a3b8"
  ),
  domain = c(
    "Within SFHA",
    "Outside SFHA",
    "Unknown"
  ),
  levels = c(
    "Within SFHA",
    "Outside SFHA",
    "Unknown"
  )
)

flood_map <- leaflet(candidate_sites) |>
  
  addTiles() |>
  
  addCircleMarkers(
    radius = 5,
    fillColor = ~flood_palette(flood_status),
    color = "#ffffff",
    weight = 1,
    fillOpacity = 0.9,
    popup = ~paste0(
      "<b>Candidate:</b> ", site_id,
      "<br><b>County:</b> ", county_name,
      "<br><b>Flood classification:</b> ",
      flood_status
    )
  ) |>
  
  addLegend(
    pal = flood_palette,
    values = ~flood_status,
    title = "Flood hazard classification",
    position = "bottomright"
  ) |>
  
  addScaleBar(position = "bottomleft")

flood_map

htmlwidgets::saveWidget(
  flood_map,
  "output/maps/dfw_flood_screening.html",
  selfcontained = TRUE
)