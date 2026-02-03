# Restaurant Scraper - SRM University, Potheri, Chennai

Real web scraping for restaurants using Puppeteer.

## Technology Stack

- Node.js
- Puppeteer (headless browser automation)
- Tesseract.js (OCR for menu images)
- Axios (image downloading)

## Installation

1. Install Node.js (v16 or higher recommended)

2. Install dependencies:
```bash
npm install
```

## Running the Scraper

Execute the main script:
```bash
npm start
```

Or directly:
```bash
node index.js
```

## What It Does

### Step 1: Google Maps - Restaurant Discovery
- Opens Google Maps
- Searches for "restaurants near SRM University, Potheri, Chennai"
- Scrolls and collects up to 20 restaurants
- Extracts: name, Google Maps URL, address

### Step 2: Google Maps - Menu Scraping
- Opens each restaurant page
- Clicks on "Menu" tab if available
- Downloads menu images
- Performs OCR to extract text and prices
- Saves images to `menu_images/` directory

### Step 3: Swiggy - Menu Scraping
- Sets location to "SRM University, Potheri, Chennai"
- Searches each restaurant by name
- If found: scrolls menu and scrapes dish names and prices
- If not found: marks as "not_found"

### Step 4: Zomato - Menu Scraping
- Sets location to "SRM University, Potheri, Chennai"
- Searches each restaurant by name
- If found: scrapes menu items and prices
- If menu is image-based: collects image URLs only (no OCR)

### Step 5: Output Generation
- Combines all data
- Saves as both JSON and CSV formats

## Output Files

All output files are saved in the `output/` directory:

- `final_output.json` - Combined data from all sources
- `final_output.csv` - Combined data in CSV format
- `restaurants_discovered.json` - List of restaurants from Google Maps
- `google_maps_menus.json` - Google Maps menu data
- `swiggy_menus.json` - Swiggy menu data
- `zomato_menus.json` - Zomato menu data

Menu images are saved in `menu_images/` directory.

## Output Schema

Each entry contains:
- `restaurant_name` - Name of the restaurant
- `source` - GOOGLE_MAPS | SWIGGY | ZOMATO
- `dish_name` - Name of the dish (nullable)
- `price` - Price as shown on the website (nullable)
- `menu_image_url` - URL of menu image (nullable)
- `scrape_timestamp` - ISO timestamp of when data was scraped

For Google Maps OCR results, an additional field:
- `ocr_text` - Raw text extracted from menu images

## Important Notes

- The scraper runs in non-headless mode (you'll see browser windows)
- Scraping takes time - be patient
- Some restaurants may not be found on Swiggy/Zomato
- Network speed affects scraping duration
- Anti-bot measures may occasionally block requests
- Selectors may break if websites update their HTML structure

## Troubleshooting

If scraping fails:
1. Check your internet connection
2. Ensure location is accessible on Swiggy/Zomato
3. Websites may have changed their HTML structure - selectors may need updating
4. Some restaurants may not have online presence on all platforms

## Data Integrity

- NO mock data
- NO fake values
- NO AI inference
- NO data cleanup
- RAW scraped data only
