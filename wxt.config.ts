import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  manifestVersion: 3,
  targetBrowsers: ['chrome', 'firefox'],
  manifest: ({ browser }) => ({
    name: '__MSG_extensionName__',
    description: '__MSG_extensionDesc__',
    default_locale: 'en_US',
    ...(browser === 'firefox'
      ? {
          browser_specific_settings: {
            gecko: {
              id: 'kazakh-script-helper@asqatqazet.github.io',
              // First desktop release supporting data_collection_permissions.
              strict_min_version: '140.0',
              data_collection_permissions: {
                required: ['none' as const],
              },
            },
            gecko_android: {
              // First Android release supporting data_collection_permissions.
              strict_min_version: '142.0',
            },
          },
        }
      : { minimum_chrome_version: '102' }),
    permissions: ['contextMenus', 'storage'],
    icons: {
      16: 'images/kazakh_16.png',
      32: 'images/kazakh_32.png',
      48: 'images/kazakh_48.png',
      128: 'images/kazakh_128.png',
    },
    action: {
      default_icon: {
        16: 'images/kazakh_16.png',
        32: 'images/kazakh_32.png',
        48: 'images/kazakh_48.png',
        128: 'images/kazakh_128.png',
      },
    },
  }),
});
