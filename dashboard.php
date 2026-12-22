<?php
defined('ABSPATH') || exit;

final class Etalva_Woo_Dashboard
{
    private const PAIR = 'etalva_admin_pair';
    private const WIDGET = 'etalva_viewer';
    private const AUTO = 'etalva_sync_changes';
    private const PENDING = 'etalva_sync_pending';
    private const VERSION = '2.13.3';
    private static $editing = false;

    public static function clear()
    {
        foreach ([self::PAIR, self::WIDGET, self::AUTO, self::PENDING] as $key) {
            delete_option($key);
        }
        wp_clear_scheduled_hook('etalva_sync_retry');
    }

    // Called only by the authenticated catalog import. Never store the catalog token.
    public static function pair($request)
    {
        $key = $request->get_header('x-etalva-store');
        if (is_string($key) && preg_match('/^[1-9][0-9]*-[0-9]+$/D', $key)) {
            $secret = hash_hmac('sha256', 'etalva-admin-v1:'.$key, $request->get_header('x-etalva-token'));
            update_option(self::PAIR, compact('key', 'secret'), false);
        }
    }

    private static function origin()
    {
        $url = defined('ETALVA_STUDIO_URL') ? untrailingslashit(ETALVA_STUDIO_URL) : 'https://etalva.com';
        if (wp_get_environment_type() === 'local' && $url === 'http://127.0.0.1:8040') {
            return $url;
        }
        return preg_match('~^https://[a-z0-9.-]+$~iD', $url) ? $url : '';
    }

    private static function domain()
    {
        $parts = wp_parse_url(home_url('/'));
        return strtolower($parts['host']).(isset($parts['port']) ? ':'.$parts['port'] : '');
    }

    public static function assets($hook)
    {
        if ($hook !== 'woocommerce_page_etalva-connect' || !current_user_can('manage_woocommerce')) {
            return;
        }
        wp_enqueue_style('etalva-admin', plugins_url('dashboard.css', __FILE__), [], self::VERSION);
        wp_enqueue_style('etalva-preview-picker', plugins_url('preview-picker.css', __FILE__), ['etalva-admin'], self::VERSION);
        wp_enqueue_style('etalva-embed-preview', plugins_url('embed-preview.css', __FILE__), ['etalva-admin'], self::VERSION);
        wp_enqueue_script('etalva-admin', plugins_url('dashboard.js', __FILE__), ['wp-element'], self::VERSION, true);
    }

    private static function can_export()
    {
        return current_user_can('edit_products') && current_user_can('upload_files') && current_user_can('manage_product_terms');
    }

    public static function mount($notice)
    {
        $config = [
            'nonce' => wp_create_nonce('etalva_dashboard'), 'ajax' => admin_url('admin-ajax.php'),
            'studio' => self::origin(), 'shop' => self::domain(), 'notice' => $notice,
            'add' => current_user_can('edit_products') ? admin_url('post-new.php?post_type=product') : '',
            'canExport' => self::can_export(), 'user' => get_current_user_id(),
            'canPublish' => current_user_can('edit_products') && current_user_can('publish_products'),
            'theme' => admin_url(wp_is_block_theme() ? 'site-editor.php' : 'customize.php'),
            'pages' => admin_url('edit.php?post_type=page'),
        ];
        echo '<div class="wrap"><div id="etalva-dashboard" data-config="'.esc_attr(wp_json_encode($config)).'">Loading Etalva…</div></div>';
    }

    private static function call($action, $input)
    {
        $pair = get_option(self::PAIR);
        $origin = self::origin();
        if (!$origin || !$pair || !get_option(Etalva_Woo_Catalog::OPTION)) {
            return new WP_Error('unpaired', 'Run Import from WooCommerce in Etalva Studio once to finish connecting this dashboard.');
        }
        $payload = wp_json_encode(['shop' => self::domain()] + $input);
        $stamp = time();
        $nonce = bin2hex(random_bytes(16));
        $message = implode("\n", [$action, $stamp, $nonce, $payload]);
        $result = wp_remote_post($origin.'/woocommerce/app/'.$action, [
            'timeout' => 12, 'redirection' => 0, 'headers' => [
                'Content-Type' => 'application/json', 'Accept' => 'application/json',
                'X-Etalva-Store' => $pair['key'], 'X-Etalva-Time' => (string) $stamp, 'X-Etalva-Nonce' => $nonce,
                'X-Etalva-Signature' => hash_hmac('sha256', $message, $pair['secret']),
            ], 'body' => $payload,
        ]);
        if (is_wp_error($result)) {
            return new WP_Error('offline', 'Could not reach Etalva. Check the Studio address and try again.');
        }
        $code = wp_remote_retrieve_response_code($result);
        $data = json_decode(wp_remote_retrieve_body($result), true);
        if ($action === 'media') {
            return $code === 200 && is_array($data) && array_key_exists('frame', $data)
                ? $data : new WP_Error('preview', 'Preview unavailable. Refresh the catalog and try again.');
        }
        if ($code !== 200 || !isset($data['products'], $data['room'], $data['widget'])) {
            $error = $data['error'] ?? '';
            $messages = [
                'order_changed' => 'The arrangement changed. Refresh before moving this item again.',
                'shared_category' => 'Manage shared categories in Studio.',
                'category' => 'Show this category before changing its products.',
                'last_product' => 'This change will take the showroom offline.',
            ];
            return new WP_Error(isset($messages[$error]) ? $error : 'request',
                $messages[$error] ?? (in_array($code, [401,403,404], true)
                    ? 'Check your plan and reconnect this shop in Etalva Studio.'
                    : ($code === 422 ? 'Please check the options and try again.' : 'Etalva could not complete the request. Try again.')));
        }

        return $data;
    }

    private static function products(&$data)
    {
        $linked = [];
        foreach ($data['products'] as &$item) {
            $id = absint($item['id']);
            $linked[$id] = true;
            if (get_post_type($id) === 'product') {
                $item['image'] = get_the_post_thumbnail_url($id, 'thumbnail');
                $item['edit'] = get_edit_post_link($id, 'raw');
            }
        }
        unset($item);
        $data['local'] = [];
        $data['terms'] = [];
        if (!current_user_can('edit_products')) {
            return;
        }
        if (current_user_can('assign_product_terms')) {
            $terms = get_terms(['taxonomy' => 'product_cat', 'hide_empty' => false]);
            if (!is_wp_error($terms)) {
                foreach ($terms as $term) {
                    $data['terms'][] = ['id' => $term->term_id, 'name' => wp_specialchars_decode($term->name, ENT_QUOTES)];
                }
            }
        }
        $posts = get_posts(['post_type' => 'product', 'post_status' => ['draft','pending','publish','private'],
            'numberposts' => -1, 'orderby' => 'modified', 'order' => 'DESC']);
        foreach ($posts as $post) {
            // Keep the query cacheable. A linked product can return to draft before the next import.
            if (isset($linked[$post->ID]) && $post->post_status !== 'draft') continue;
            if (!current_user_can('edit_post', $post->ID)) continue;
            $product = wc_get_product($post->ID);
            if (!$product) continue;
            $category = get_the_terms($post, 'product_cat');
            $names = is_array($category) ? array_map(static function ($term) {
                return wp_specialchars_decode($term->name, ENT_QUOTES);
            }, $category) : [];
            $data['local'][] = [
                'id' => (string) $post->ID, 'title' => $product->get_name() ?: 'Untitled product',
                'price' => $product->get_price() !== '' ? $product->get_price() : null,
                'currency' => get_woocommerce_currency(), 'category' => $names[0] ?? '', 'categories' => $names,
                'image' => get_the_post_thumbnail_url($post, 'thumbnail'), 'edit' => get_edit_post_link($post, 'raw'),
                'status' => $post->post_status === 'publish' ? 'Not synced' : ucfirst($post->post_status),
                'incomplete' => self::incomplete($product),
            ];
        }
    }

    private static function incomplete($product)
    {
        return $product->get_meta('_etalva_owner') && $product->get_meta('_etalva_complete') !== 'yes';
    }

    // Local WooCommerce actions use the signed-in operator's permissions, never the Studio token.
    private static function edit_products($action, $input)
    {
        $publish = $action === 'publish';
        if (!get_option(self::PAIR) || !get_option(Etalva_Woo_Catalog::OPTION) || !current_user_can('edit_products')
            || !current_user_can($publish ? 'publish_products' : 'assign_product_terms')) {
            wp_send_json_error(['message' => 'Check your WooCommerce permissions and connection.'], 403);
        }
        $ids = $input['ids'] ?? [];
        if (!is_array($ids) || !$ids || count($ids) > 20) {
            wp_send_json_error(['message' => 'Select up to 20 products per request.'], 400);
        }
        foreach ($ids as $id) {
            if ((!is_int($id) && !is_string($id)) || (int) $id < 1 || (string) (int) $id !== (string) $id) {
                wp_send_json_error(['message' => 'Invalid product selection. Refresh the catalog.'], 400);
            }
        }
        if (!$publish) {
            $term = $input['term'] ?? null;
            if (!is_int($term) || $term < 1 || !(get_term($term, 'product_cat') instanceof WP_Term)) {
                wp_send_json_error(['message' => 'Choose an existing WooCommerce category.'], 400);
            }
        }
        $done = [];
        self::$editing = true;
        foreach (array_unique($ids) as $id) {
            $id = (int) $id;
            try {
                if (get_post_type($id) !== 'product' || !current_user_can('edit_post', $id)) continue;
                $status = get_post_status($id);
                if (!in_array($status, $publish ? ['draft'] : ['draft','pending','private','publish'], true)) continue;
                $product = wc_get_product($id);
                if (!$product || self::incomplete($product)) continue;
                if ($publish) {
                    if ($product->get_status('edit') !== 'draft') continue;
                    $product->set_status('publish');
                    if (!$product->save() || get_post_status($id) !== 'publish') continue;
                } else {
                    $categories = $product->get_category_ids('edit');
                    if (!in_array($term, $categories, true)) {
                        $categories[] = $term;
                        $product->set_category_ids($categories);
                        if (!$product->save() || !has_term($term, 'product_cat', $id)) continue;
                    }
                }
                $done[] = (string) $id;
            } catch (Throwable $e) {
                // Keep processing the remaining products and report skipped IDs by omission.
                continue;
            }
        }
        self::$editing = false;
        wp_send_json_success(['done' => $done]);
    }

    // Only cache fields used by the WordPress storefront. Studio keeps the full design.
    private static function widget_settings($data)
    {
        $widget = $data['widget'] ?? null;
        $shop = $data['storeShop'] ?? null;
        $pair = get_option(self::PAIR);
        if (!is_array($widget) || !is_string($shop)
            || !preg_match('/^woo-([1-9][0-9]*-[0-9]+)-[a-f0-9]{24}$/D', $shop, $match)
            || $match[1] !== ($pair['key'] ?? null)
            || ($data['viewer'] ?? null) !== '/woocommerce/product/'.$shop.'/'
            || !in_array($widget['placement'] ?? null, ['gallery', 'inline', 'shortcode'], true)
            || !is_bool($widget['enabled'] ?? null) || !is_bool($widget['storeEnabled'] ?? null)
            || !is_bool($widget['customStyle'] ?? null) || !is_array($widget['appearance'] ?? null)) {
            return null;
        }

        // Number inputs may arrive as decimal strings. Reject units, fractions and booleans.
        $height = $widget['height'] ?? null;
        $radius = $widget['appearance']['radius'] ?? null;
        if ((!is_int($height) && !is_string($height)) || !preg_match('/^[0-9]{3}$/D', (string) $height)
            || (int) $height < 280 || (int) $height > 720
            || (!is_int($radius) && !is_string($radius)) || !preg_match('/^[0-9]{1,2}$/D', (string) $radius)
            || (int) $radius > 64) {
            return null;
        }

        return [
            'path' => '/woocommerce/product/'.$shop.'/', 'storeShop' => $shop,
            'enabled' => $widget['enabled'], 'storeEnabled' => $widget['storeEnabled'],
            'placement' => $widget['placement'], 'height' => (int) $height,
            'customStyle' => $widget['customStyle'], 'appearance' => ['radius' => (int) $radius],
        ];
    }

    public static function ajax()
    {
        check_ajax_referer('etalva_dashboard', 'nonce');
        if (!current_user_can('manage_woocommerce')) wp_send_json_error(null, 403);
        $action = sanitize_key(wp_unslash($_POST['task'] ?? ''));
        if ($action === 'revoke') {
            Etalva_Woo_Catalog::revoke();
            wp_send_json_success();
        }
        if (!in_array($action, ['data','visibility','order','widget','permissions','sync','automatic','publish','add_category','media'], true)
            || !function_exists('wc_get_product')) wp_send_json_error(null, 400);
        if (isset($_POST['payload']) && !is_string($_POST['payload'])) wp_send_json_error(null, 400);
        $input = json_decode(sanitize_textarea_field(wp_unslash($_POST['payload'] ?? '{}')), true, 16);
        if (!is_array($input)) wp_send_json_error(null, 400);
        if ($action === 'automatic' && !is_bool($input['enabled'] ?? null)) {
            wp_send_json_error(['message' => 'Choose whether to enable automatic sync.'], 400);
        }
        if ($action === 'publish' || $action === 'add_category') {
            self::edit_products($action, $input);
            return;
        }
        if ($action === 'permissions' && !self::can_export()) wp_send_json_error(null, 403);
        $data = $action === 'automatic' ? self::call('data', []) : self::call($action, $input);
        if (is_wp_error($data)) {
            wp_send_json_error(['error' => $data->get_error_code(), 'message' => $data->get_error_message()], 409);
        }
        if ($action === 'media') {
            wp_send_json_success($data);
            return;
        }
        $widget = self::widget_settings($data);
        if ($widget === null || !is_bool($data['drafts'] ?? null)) {
            wp_send_json_error(['message' => 'Invalid store settings from Etalva. Refresh and try again.'], 502);
        }
        if ($action === 'permissions') {
            update_option(Etalva_Woo_Catalog::DRAFTS, $data['drafts'] ? get_option(Etalva_Woo_Catalog::OPTION) : '', false);
        }
        if ($action === 'automatic') {
            update_option(self::AUTO, $input['enabled'] ? 'yes' : 'no', false);
            if (!$input['enabled']) delete_option(self::PENDING);
        }
        if ($action === 'sync' && !empty($data['started'])) delete_option(self::PENDING);
        update_option(self::WIDGET, $widget, false);
        $data['automatic'] = get_option(self::AUTO) === 'yes';
        $data['pending'] = (bool) get_option(self::PENDING);
        $data['drafts'] = $data['drafts'] && get_option(Etalva_Woo_Catalog::DRAFTS) === get_option(Etalva_Woo_Catalog::OPTION);
        self::products($data);
        wp_send_json_success($data);
    }

    public static function changed($id)
    {
        if (get_option(self::AUTO) !== 'yes' || !get_option(self::PAIR)) return;
        if (is_object($id)) $id = $id->get_id();
        if (!in_array(get_post_type($id), ['product','product_variation'], true)) return;
        update_option(self::PENDING, wp_generate_uuid4(), false);
        // The dashboard requests one sync after the final batch. Retry if the browser closes early.
        if (self::$editing) {
            if (!wp_next_scheduled('etalva_sync_retry')) wp_schedule_single_event(time()+60, 'etalva_sync_retry');
            return;
        }
        add_action('shutdown', [self::class, 'push']);
    }

    public static function push()
    {
        $pending = get_option(self::PENDING);
        if (!$pending || get_option(self::AUTO) !== 'yes') return;
        $result = self::call('sync', []);
        if (!is_wp_error($result) && !empty($result['started']) && $pending === get_option(self::PENDING)) {
            delete_option(self::PENDING);
        } elseif (!wp_next_scheduled('etalva_sync_retry')) {
            wp_schedule_single_event(time()+60, 'etalva_sync_retry');
        }
    }

    public static function store($attributes = [])
    {
        $widget = get_option(self::WIDGET);
        if (empty($widget['storeEnabled']) || !get_option(Etalva_Woo_Catalog::OPTION)
            || !preg_match('/^woo-\d+-\d+-[a-f0-9]{24}$/D', $widget['storeShop'] ?? '')
            || !self::origin() || !class_exists('WC_AJAX') || !function_exists('wc_get_cart_url')) return '';
        $options = shortcode_atts([
            'height' => 680, 'mobile_height' => '', 'tablet_height' => '',
            'radius' => 0, 'mobile_radius' => '', 'tablet_radius' => '',
        ], $attributes, 'etalva_store');
        $height = max(480, min(1200, absint($options['height'])));
        $mobile = $options['mobile_height'] === '' ? $height : max(480, min(1200, absint($options['mobile_height'])));
        $tablet = $options['tablet_height'] === '' ? $height : max(480, min(1200, absint($options['tablet_height'])));
        $radius = min(64, absint($options['radius']));
        $mobileRadius = $options['mobile_radius'] === '' ? $radius : min(64, absint($options['mobile_radius']));
        $tabletRadius = $options['tablet_radius'] === '' ? $radius : min(64, absint($options['tablet_radius']));
        wp_enqueue_script('etalva-store', plugins_url('etalva-store.js', __FILE__), ['wc-add-to-cart'], self::VERSION, true);
        return '<etalva-store data-platform="woo" data-shop="'.esc_attr($widget['storeShop']).'" data-origin="'.esc_url(self::origin())
            .'" data-height="'.$height.'" data-radius="'.$radius.'" data-mobile-height="'.$mobile.'" data-mobile-radius="'.$mobileRadius
            .'" data-tablet-height="'.$tablet.'" data-tablet-radius="'.$tabletRadius
            .'" data-cart-url="'.esc_url(wc_get_cart_url()).'" data-add-url="'.esc_url(WC_AJAX::get_endpoint('add_to_cart'))
            .'" data-count-url="'.esc_url(rest_url('wc/store/v1/cart')).'"></etalva-store>';
    }

    public static function viewer($shortcode = false)
    {
        static $shown = false;
        $widget = get_option(self::WIDGET);
        if ($shown || empty($widget['enabled']) || !get_option(Etalva_Woo_Catalog::OPTION)
            || !is_singular('product') || ($shortcode !== ($widget['placement'] === 'shortcode'))) return '';
        $id = get_queried_object_id();
        if (get_post_status($id) !== 'publish' || post_password_required($id)) return '';
        $shown = true;
        wp_enqueue_script('etalva-viewer', plugins_url('viewer.js', __FILE__), [], self::VERSION, true);
        $radius = !empty($widget['customStyle']) ? min(64, absint($widget['appearance']['radius'] ?? 0)) : 0;
        return '<iframe hidden class="etalva-product-viewer" title="Etalva 3D viewer" data-placement="'.esc_attr($widget['placement'])
            .'" data-src="'.esc_url(self::origin().$widget['path'].$id).'" allow="fullscreen" style="border:0;'.($radius ? 'border-radius:'.$radius.'px;' : '').'width:100%;height:'.absint($widget['height']).'px"></iframe>';
    }
}

add_action('admin_enqueue_scripts', ['Etalva_Woo_Dashboard','assets']);
add_action('wp_ajax_etalva_dashboard', ['Etalva_Woo_Dashboard','ajax']);
add_action('etalva_sync_retry', ['Etalva_Woo_Dashboard','push']);
foreach (['woocommerce_update_product','woocommerce_new_product','woocommerce_update_product_variation','woocommerce_product_set_stock','woocommerce_variation_set_stock','before_delete_post','wp_trash_post','untrashed_post'] as $etalva_event) {
    add_action($etalva_event, ['Etalva_Woo_Dashboard','changed']);
}
unset($etalva_event);
add_shortcode('etalva_viewer', static function () { return Etalva_Woo_Dashboard::viewer(true); });
add_shortcode('etalva_store', ['Etalva_Woo_Dashboard', 'store']);
// Send the authoritative quantity with Woo's successful add response, even
// when the storefront's REST cart is cached or disabled.
add_action('woocommerce_ajax_added_to_cart', static function () {
    if (sanitize_text_field(wp_unslash($_SERVER['HTTP_X_ETALVA_EMBED'] ?? '')) === '1' && !headers_sent() && WC()->cart) {
        header('X-Etalva-Cart-Count: '.absint(WC()->cart->get_cart_contents_count()));
    }
});
add_action('woocommerce_before_single_product_summary', static function () {
    echo wp_kses(Etalva_Woo_Dashboard::viewer(), [
        'iframe' => [
            'hidden' => true, 'class' => true, 'title' => true, 'data-placement' => true,
            'data-src' => true, 'allow' => true, 'style' => true,
        ],
    ]);
}, 21);
add_filter('render_block', static function ($html, $block) {
    if (in_array($block['blockName'] ?? '', ['woocommerce/product-image-gallery','woocommerce/product-gallery'], true)) {
        return $html.Etalva_Woo_Dashboard::viewer();
    }
    return $html;
}, 10, 2);

