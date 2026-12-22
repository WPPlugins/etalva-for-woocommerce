=== Etalva for WooCommerce ===
Contributors: etalva
Tags: woocommerce, 3d store, product viewer, virtual showroom, catalog
Requires at least: 6.5
Tested up to: 7.2
Requires PHP: 7.4
Stable tag: 2.13.3
License: GPL-2.0-or-later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Embed an interactive 3D showroom in your WooCommerce store. Display products in 3D and let shoppers add them to their existing cart.

== Description ==

Turn your WooCommerce catalog into a store visitors can explore wall by wall. Show a single 3D product on its existing page or place the complete showroom on your homepage. Shoppers choose a variation and add it directly to the WooCommerce cart.

**Service requirement**

This plugin connects to [Etalva](https://etalva.com/). You need WooCommerce and an Etalva account with access to the WooCommerce integration. A paid plan may be required. Optional AI generation and try-ons can use the merchant's Etalva balance. Review your plan and rates in Studio before enabling them.

**What you can do**

* Sync your published catalog and optionally refresh it automatically after changes.
* Arrange categories and products, control visibility and preview the showroom privately.
* Allow Studio to create WooCommerce drafts if you choose. Review and publish them in WordPress.
* Replace a supported product gallery or add a separate viewer. Enable the fitting room for eligible products.
* Configure controls, height, borders and shadows separately for desktop, tablet and mobile. Preview portrait and landscape before applying your changes.

== Installation ==

1. Install and activate WooCommerce, then activate Etalva for WooCommerce.
2. In Etalva Studio, open Integrations → WooCommerce. Enter your shop URL and select Detect plugin.
3. Follow the approval link. Match the code in WordPress to the code in Studio. Approve only requests you started.
4. Return to Studio to finish the import. Open WooCommerce → Etalva in WordPress to arrange the catalog.
5. Publish the store in Studio. Under Embed 3D store, enable the embed and add [etalva_store] in a Shortcode block on your page.

== Frequently Asked Questions ==

= Can I show a model on just the product page? =

Open Product pages, enable the viewer and choose a placement. For manual placement, choose the shortcode option and insert [etalva_viewer] once on the single product template.

= Can I use different sizes on phones and tablets? =

Yes. Select a device in the live preview and adjust its settings. Apply saves all three layouts for this shop. Saved settings override shortcode dimensions.

= Where does checkout happen? =

Products added from the embedded showroom go to the shop's WooCommerce cart. WooCommerce validates stock, prices and checkout.

= What happens when I disconnect? =

Revoking access or deactivating the plugin clears local connection settings and stops sync. It does not remove WooCommerce products or delete data already imported into Etalva. Manage that data through Studio or contact support@etalva.com.

== External services ==

**Etalva** provides catalog management, hosted 3D content, previews and optional virtual try-on.

* Studio contacts the site's REST API for pairing and imports. After approval it receives product IDs, names, descriptions, links, prices, stock, variations, categories, image URLs and currency. Optional draft access lets Studio send products and images to WooCommerce. WordPress may download these images from their source URLs.
* Opening the connected dashboard sends signed requests with the shop domain, connection ID and requested actions to Etalva. Automatic sync sends a refresh request after catalog changes when enabled.
* When a viewer or store is embedded, visitors' browsers contact Etalva with the shop or product identifier and website origin. Like other hosted content, these requests expose network and browser information including the IP address. The embed receives the cart count and add-to-cart result. WooCommerce processes the cart and checkout.
* If a visitor requests an AI try-on, their selected photo and product are sent to Etalva for processing with its AI provider. The feature is optional.

[Etalva terms of service](https://etalva.com/terms-of-service) | [Etalva privacy policy](https://etalva.com/privacy-policy)

== Development ==

The package includes the dashboard source in src/ and the Lucide license in lucide-license.txt. To rebuild dashboard.js, run these commands from the plugin directory with Node.js and npm installed.

    npm install --no-save --no-package-lock esbuild@0.25.12 lucide@1.94.0
    npx esbuild src/woo-admin.jsx --bundle --minify --target=es2020 --format=iife --outfile=dashboard.js

== Changelog ==

= 2.13.3 =
* Improve dashboard query caching by filtering synced products in PHP. Products returned to draft remain available in the local list.

= 2.13.2 =
* Fix automatic sync so malformed settings cannot enable it. Validate viewer and store settings before saving them in WordPress.

= 2.13.1 =
* Document installation, permissions, hosted services and how to rebuild the dashboard.

= 2.13.0 =
* Preview phone and tablet layouts in portrait and landscape.
