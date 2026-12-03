const fs = require('fs').promises;
const path = require('path');
const log = require('../../util/log');

class I18n {
  constructor() {
    this.translations = {};
    this.currentLocale = 'zh';
    this.fallbackLocale = 'en';
  }

  async loadTranslations() {
    try {
      const localesDir = path.join(__dirname, 'locales');
      const files = await fs.readdir(localesDir);

      for (const file of files) {
        if (file.endsWith('.json')) {
          const locale = file.replace('.json', '');
          // eslint-disable-next-line no-await-in-loop
          const content = await fs.readFile(path.join(localesDir, file), 'utf-8');
          this.translations[locale] = JSON.parse(content);
        }
      }

      log.info('已加载的语言:', Object.keys(this.translations));
    } catch (error) {
      log.error('加载翻译文件时出错:', error);
      throw error;
    }
  }

  setLocale(locale) {
    let locale_arr = [];
    if (locale.includes('-')) {
      locale_arr = locale.split('-');
    } else if (locale.includes('_')) {
      locale_arr = locale.split('_');
    } else {
      locale_arr = [locale];
    }
    const locale_key = locale_arr[0];
    if (this.translations[locale]) {
      this.currentLocale = locale;
    } else if (this.translations[locale_key]) {
      this.currentLocale = locale_key;
    } else {
      log.warn(`语言 ${locale} 不存在，使用默认语言 ${this.fallbackLocale}`);
      this.currentLocale = this.fallbackLocale;
    }
  }

  t(key) {
    const keys = key.split('.');
    let translation = this.translations[this.currentLocale];

    for (const k of keys) {
      translation = translation?.[k];
    }

    if (!translation) {
      log.warn(`未匹配翻译 [${this.currentLocale}] ${key}`);

      if (this.currentLocale !== this.fallbackLocale) {
        let fallbackTranslation = this.translations[this.fallbackLocale];
        for (const k of keys) {
          fallbackTranslation = fallbackTranslation?.[k];
        }
        if (!fallbackTranslation) {
          log.warn(`未匹配后备翻译 [${this.fallbackLocale}] ${key}`);
          return key;
        }
        return fallbackTranslation;
      }
      return key;
    }

    return translation;
  }

  getAvailableLocales() {
    return Object.keys(this.translations);
  }

  getCurrentLocale() {
    return this.currentLocale;
  }
}

// 创建单例实例
const i18n = new I18n();
i18n.loadTranslations();

module.exports = i18n;
