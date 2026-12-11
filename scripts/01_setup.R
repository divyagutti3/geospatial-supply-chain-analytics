# ==================================================
# Geospatial Supply Chain Analytics
# DFW Distribution Center Site Selection
# Author: Divya Gutti
# 01 - Environment Setup
# ==================================================

# Load libraries

library(sf)
library(tidyverse)
library(tidycensus)
library(tigris)
library(httr2)
library(jsonlite)
library(leaflet)

# Global settings

options(tigris_use_cache = TRUE)
options(timeout = 300)

# Study parameters

data_year <- 2024

county_codes <- c(
  "085" = "Collin",
  "113" = "Dallas",
  "121" = "Denton",
  "439" = "Tarrant"
)

# Coordinate reference systems

analysis_crs <- 32614
web_crs <- 4326

message("Project environment ready.")