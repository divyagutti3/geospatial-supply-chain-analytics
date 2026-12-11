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