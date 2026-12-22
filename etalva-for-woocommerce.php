<?php
/**
 * Plugin Name: Etalva for WooCommerce
 * Description: Manage your Etalva showroom, catalog sync and 3D product viewers from WooCommerce.
 * Version: 2.13.3
 * Author: Etalva
 * Requires at least: 6.5
 * Requires PHP: 7.4
 * Requires Plugins: woocommerce
 * License: GPL-2.0-or-later
 * License URI: https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain: etalva-for-woocommerce
 */

defined('ABSPATH') || exit;

require_once __DIR__.'/dashboard.php';

final class Etalva_Woo_Catalog
{
    public const OPTION = 'etalva_catalog_grant';
    public const DRAFTS = 'etalva_draft_grant';
    private const PAGE = 'etalva-connect';

    public static function register_menu()
    {
        add_submenu_page('woocommerce', 'Etalva', 'Etalva', 'manage_woocommerce', self::PAGE, [self::class, 'settings']);
    }

    public static function revoke()
    {
        Etalva_Woo_Dashboard::clear();
        delete_option(self::OPTION);
        delete_option(self::DRAFTS);
    }

    public static function settings()
    {
        if (!current_user_can('manage_woocommerce')) {
            wp_die('WooCommerce manager access is required.');
        }
        $challenge = isset($_GET['challenge']) && is_string($_GET['challenge']) ? sanitize_text_field(wp_unslash($_GET['challenge'])) : '';
        $expires = isset($_GET['expires']) ? (int) $_GET['expires'] : 0;
        $valid = preg_match('/^[a-f0-9]{64}$/D', $challenge) && $expires > time() && $expires <= time() + 660;
        $action = 'etalva_grant_'.$challenge.'_'.$expires;
        $notice = '';
        if (isset($_POST['etalva_revoke'])) {
            check_admin_referer('etalva_revoke');
            self::revoke();
            $valid = false;
            $notice = 'Etalva access was revoked.';
        } elseif (isset($_POST['etalva_approve']) && $valid && function_exists('wc_get_products')) {
            check_admin_referer($action);
            Etalva_Woo_Dashboard::clear();
            // Store only the digest. The private token stays in the Etalva installation.
            update_option(self::OPTION, $challenge, false);
            update_option(self::DRAFTS, isset($_POST['etalva_drafts']) && current_user_can('edit_products')
                && current_user_can('upload_files') && current_user_can('manage_product_terms') ? $challenge : '', false);
            $notice = 'Approved. Return to Etalva Studio to see your import.';
        }
        $active = get_option(self::OPTION, '');
        if ($active && (!$challenge || $active === $challenge)) {
            Etalva_Woo_Dashboard::mount($notice);
            return;
        }
        $code = strtoupper(substr($challenge, 0, 8));
        ?>
        <div class="wrap">
            <h1>Etalva for WooCommerce</h1>
            <?php if ($notice) : ?><div class="notice notice-success inline"><p><?php echo esc_html($notice); ?></p></div><?php endif; ?>
            <?php if (!function_exists('wc_get_products')) : ?>
                <p>Activate WooCommerce before connecting your store.</p>
            <?php elseif ($valid && $active !== $challenge) : ?>
                <h2>Approve catalog access</h2>
                <p>Only approve a connection you started in Etalva Studio. Check that both screens show the same code.</p>
                <h2><code><?php echo esc_html($code); ?></code></h2>
                <p>Etalva can read published products, prices, images, categories, availability and currency. WooCommerce managers can also use Etalva here to manage the connected catalog’s visibility, arrangement and 3D viewer. Orders and customers stay private.</p>
                <?php if ($active) : ?><p>Approval replaces this site's previous Etalva connection.</p><?php endif; ?>
                <form method="post">
                    <?php wp_nonce_field($action); ?>
                    <?php if (current_user_can('edit_products') && current_user_can('upload_files') && current_user_can('manage_product_terms')) : ?>
                    <label><input type="checkbox" name="etalva_drafts" value="1"> Allow draft creation with photos, categories and size variations. Products stay unpublished until you publish them.</label>
                    <?php endif; ?>
                    <?php submit_button('Approve catalog access', 'primary', 'etalva_approve'); ?>
                </form>
            <?php elseif (!$notice && $challenge && !$valid) : ?>
                <p>This request expired. Start again in Etalva Studio.</p>
            <?php elseif (!$active && !$notice) : ?>
                <p>In Etalva Studio, open Integrations → WooCommerce, enter your store address and select Detect plugin. Follow the approval link that appears there.</p>
            <?php endif; ?>
            <?php if (!$active || $valid) : ?>
                <p>This connector requires an <a href="https://etalva.com/">Etalva</a> account with WooCommerce access. A subscription may be required.
                Connecting allows catalog transfers and signed requests to Etalva. Enabled viewers load hosted content for visitors.
                See the <a href="https://etalva.com/privacy-policy">privacy policy</a> and <a href="https://etalva.com/terms-of-service">terms of service</a>.</p>
            <?php endif; ?>
            <?php if ($active) : ?>
                <h2>Current access</h2>
                <p><?php echo $active === get_option(self::DRAFTS) ? 'Catalog access and draft creation are active.' : 'Read-only catalog access is active.'; ?> Revoking stops transfers and preserves existing products.</p>
                <form method="post">
                    <?php wp_nonce_field('etalva_revoke'); ?>
                    <?php submit_button('Revoke access', 'secondary', 'etalva_revoke'); ?>
                </form>
            <?php endif; ?>
        </div>
        <?php
    }

    public static function authorized($request)
    {
        $token = $request->get_header('x-etalva-token');
        $digest = get_option(self::OPTION, '');

        return function_exists('wc_get_products') && is_string($token) && preg_match('/^[a-f0-9]{64}$/D', $token)
            && $digest && hash_equals($digest, hash('sha256', $token));
    }

    public static function routes()
    {
        register_rest_route('etalva/v1', '/status', [
            'methods' => 'POST',
            'permission_callback' => '__return_true',
            'callback' => static function ($request) {
                $approved = self::authorized($request);
                return new WP_REST_Response([
                    'connector' => 'etalva-woo-v1',
                    'woocommerce' => function_exists('wc_get_products'),
                    'approved' => $approved,
                    'drafts' => $approved && get_option(self::DRAFTS) === get_option(self::OPTION),
                    'currency' => $approved ? get_woocommerce_currency() : null,
                ], 200, ['Cache-Control' => 'private, no-store']);
            },
        ]);
        register_rest_route('etalva/v1', '/drafts', [
            'methods' => 'POST',
            'permission_callback' => static function ($request) {
                return self::authorized($request) && get_option(self::DRAFTS) === get_option(self::OPTION);
            },
            'callback' => [self::class, 'draft'],
        ]);
        register_rest_route('etalva/v1', '/catalog', [
            'methods' => 'POST',
            'permission_callback' => [self::class, 'authorized'],
            'callback' => [self::class, 'catalog'],
            'args' => ['page' => ['type' => 'integer', 'minimum' => 1, 'default' => 1]],
        ]);
    }

    private static function photo($image, $parent)
    {
        if (isset($image['bytes']) && is_string($image['bytes'])) {
            $bytes = base64_decode($image['bytes'], true);
        } elseif (!empty($image['src']) && is_string($image['src']) && strpos($image['src'], 'https://') === 0) {
            $response = wp_safe_remote_get($image['src'], ['timeout' => 15, 'limit_response_size' => 10485761]);
            if (is_wp_error($response) || wp_remote_retrieve_response_code($response) !== 200) {
                throw new RuntimeException();
            }
            $bytes = wp_remote_retrieve_body($response);
        }
        if (empty($bytes) || strlen($bytes) > 10485760) {
            throw new RuntimeException();
        }
        $size = @getimagesizefromstring($bytes);
        $ext = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'][$size['mime'] ?? ''] ?? null;
        if (!$ext || $size[0] > 8000 || $size[1] > 8000) {
            throw new RuntimeException();
        }
        $file = wp_tempnam('etalva');
        try {
            if (!$file || !file_put_contents($file, $bytes)) {
                throw new RuntimeException();
            }
            $id = media_handle_sideload(['name' => 'etalva-'.hash('sha256', $bytes).'.'.$ext, 'tmp_name' => $file], $parent);
            if (is_wp_error($id)) {
                throw new RuntimeException();
            }
            return $id;
        } finally {
            if ($file && is_file($file)) {
                wp_delete_file($file);
            }
        }
    }

    // Never forward arbitrary REST parameters, publication status, or metadata keys.
    public static function draft($request)
    {
        $data = $request->get_json_params();
        $p = $data['product'] ?? [];
        $sku = $p['sku'] ?? '';
        $rows = $data['variations'] ?? [];
        $details = $p['meta_data'][0]['value'] ?? null;
        if (!is_string($sku) || !preg_match('/^ETALVA-[a-f0-9]{24}$/D', $sku) || empty($p['name'])
            || !is_array($details) || !is_array($rows) || count($rows) > 100
            || empty($p['images']) || !is_array($p['images']) || count($p['images']) > 80
            || ($data['currency'] ?? '') !== get_woocommerce_currency()) {
            return new WP_Error('invalid_draft', 'Check the product fields and store currency.', ['status' => 422]);
        }
        require_once ABSPATH.'wp-admin/includes/file.php';
        require_once ABSPATH.'wp-admin/includes/media.php';
        require_once ABSPATH.'wp-admin/includes/image.php';
        try {
            $existing = wc_get_product_id_by_sku($sku);
            $owner = get_option(self::OPTION);
            if ($existing) {
                $product = wc_get_product($existing);
                if (!$product || $product->get_meta('_etalva_owner') !== $owner) {
                    return new WP_Error('duplicate', 'SKU already taken.', ['status' => 409]);
                }
                if ($product->get_meta('_etalva_complete') === 'yes') {
                    return new WP_REST_Response(['id' => (int) $existing], 200);
                }
                if ($product->get_status() !== 'draft') {
                    return new WP_Error('published', 'Check the existing product.', ['status' => 409]);
                }
            } else {
                $category = sanitize_text_field($data['category'] ?? '');
                $term = term_exists($category, 'product_cat') ?: wp_insert_term($category, 'product_cat');
                if (is_wp_error($term) || empty($term['term_id'])) {
                    throw new RuntimeException();
                }
                $product = $rows ? new WC_Product_Variable() : new WC_Product_Simple();
                $product->set_status('draft');
                $product->set_sku($sku);
                $product->set_name(sanitize_text_field($p['name']));
                $product->set_description(wp_kses_post($p['description'] ?? ''));
                $product->set_short_description(wp_kses_post($p['short_description'] ?? ''));
                $product->set_category_ids([(int) $term['term_id']]);
                $product->update_meta_data('_etalva_product', map_deep($details, 'sanitize_text_field'));
                $product->update_meta_data('_etalva_owner', $owner);
                if ($rows) {
                    $attribute = new WC_Product_Attribute();
                    $attribute->set_name('Size');
                    $attribute->set_options(array_map(static function ($v) {
                        return sanitize_text_field($v['attributes'][0]['option']);
                    }, $rows));
                    $attribute->set_visible(true);
                    $attribute->set_variation(true);
                    $product->set_attributes([$attribute]);
                } else {
                    $product->set_regular_price(wc_format_decimal($p['etalva_regular_price'] ?? $p['regular_price'] ?? ''));
                    if (isset($p['sale_price'])) $product->set_sale_price(wc_format_decimal($p['sale_price']));
                    $product->set_stock_status(($p['stock_status'] ?? '') === 'outofstock' ? 'outofstock' : 'instock');
                }
                $product->save();
            }
            $id = $product->get_id();
            $photos = array_values(array_filter(array_merge([$product->get_image_id()], $product->get_gallery_image_ids())));
            foreach (array_slice($p['images'], count($photos)) as $image) {
                $photos[] = self::photo($image, $id);
                $product->set_image_id($photos[0]);
                $product->set_gallery_image_ids(array_slice($photos, 1));
                $product->save();
            }
            foreach (array_values($rows) as $i => $v) {
                if (wc_get_product_id_by_sku($sku.'-'.$i)) continue;
                $variant = new WC_Product_Variation();
                $variant->set_parent_id($id);
                $variant->set_sku($sku.'-'.$i);
                $variant->set_attributes(['size' => sanitize_text_field($v['attributes'][0]['option'])]);
                $variant->set_regular_price(wc_format_decimal($v['etalva_regular_price'] ?? $v['regular_price'] ?? ''));
                if (isset($v['sale_price'])) $variant->set_sale_price(wc_format_decimal($v['sale_price']));
                $variant->set_manage_stock(!empty($v['manage_stock']));
                if (!empty($v['manage_stock'])) $variant->set_stock_quantity(absint($v['stock_quantity']));
                $variant->set_stock_status(($v['stock_status'] ?? '') === 'outofstock' ? 'outofstock' : 'instock');
                $variant->save();
            }
            if ($rows) WC_Product_Variable::sync($id);
            $product->update_meta_data('_etalva_complete', 'yes');
            $product->save_meta_data();
            return new WP_REST_Response(['id' => $id], 201);
        } catch (Throwable $error) {
            return new WP_Error('draft_failed', 'Check the draft, images and product options.', ['status' => 422]);
        }
    }

    public static function catalog($request)
    {
        Etalva_Woo_Dashboard::pair($request);
        $result = wc_get_products([
            'status' => 'publish', 'limit' => 50, 'page' => (int) $request['page'],
            'paginate' => true, 'orderby' => 'ID', 'order' => 'ASC',
        ]);
        $items = [];
        foreach ($result->products as $product) {
            $id = $product->get_id();
            if ($product->get_status() !== 'publish' || get_post_field('post_password', $id) !== ''
                || !in_array($product->get_catalog_visibility(), ['visible', 'catalog'], true)) {
                continue;
            }
            $images = [];
            $ids = array_merge([$product->get_image_id()], $product->get_gallery_image_ids());
            foreach (array_unique(array_filter($ids)) as $image_id) {
                $url = wp_get_attachment_image_url($image_id, 'full');
                if ($url) {
                    $images[] = ['src' => $url];
                }
            }
            $terms = wp_get_post_terms($id, 'product_cat', ['fields' => 'names']);
            $options = [];
            $regular = $product->is_type('simple') ? $product->get_regular_price() : null;
            if ($product->is_type('variable')) {
                $prices = $product->get_variation_prices();
                $current = array_unique($prices['price']);
                $original = array_unique($prices['regular_price']);
                if (count($current) === 1 && count($original) === 1 && reset($current) == $product->get_price()) {
                    $regular = reset($original);
                }
                foreach ($product->get_available_variations('objects') as $variant) {
                    $attributes = $variant->get_variation_attributes();
                    if (!$variant->is_purchasable() || !$variant->is_in_stock() || in_array('', $attributes, true)) {
                        continue;
                    }
                    $options[] = ['id' => $variant->get_id(), 'label' => implode(' / ', array_values($attributes))];
                }
            }
            $items[] = [
                'id' => $id, 'name' => $product->get_name(), 'type' => $product->get_type(),
                'permalink' => $product->get_permalink(), 'description' => $product->get_description(),
                'price' => $product->get_price(), 'regular_price' => $regular, 'stock_status' => $product->get_stock_status(),
                'purchasable' => $product->is_purchasable(), 'etalva_options' => $options, 'images' => $images,
                'categories' => !is_wp_error($terms) && $terms ? [['name' => $terms[0]]] : [],
            ];
        }

        return new WP_REST_Response($items, 200, [
            'X-WP-TotalPages' => (int) $result->max_num_pages, 'Cache-Control' => 'private, no-store',
        ]);
    }
}

add_action('admin_menu', [Etalva_Woo_Catalog::class, 'register_menu'], 60);
add_action('rest_api_init', [Etalva_Woo_Catalog::class, 'routes']);
register_deactivation_hook(__FILE__, [Etalva_Woo_Catalog::class, 'revoke']);

// WooCommerce validates the shareable link and builds its own cart session.
add_filter('woocommerce_get_checkout_url', static function ($url) {
    // A public link only selects a destination. No mutation or privileged action occurs here.
    // phpcs:ignore WordPress.Security.NonceVerification.Recommended
    if (get_query_var('checkout-link') && isset($_GET['products']) && sanitize_text_field(wp_unslash($_GET['etalva_cart'] ?? '')) === '1') {
        return wc_get_cart_url();
    }
    return $url;
});
