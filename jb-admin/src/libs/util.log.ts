function typeColor(type: string): string {
    let color = '';
    switch (type) {
      case 'default': color = '#35495E'; break;
      case 'primary': color = '#3488ff'; break;
      case 'success': color = '#43B883'; break;
      case 'warning': color = '#e6a23c'; break;
      case 'danger': color = '#f56c6c'; break;
      default: break;
    }
    return color;
}

type ColorFul = {
    text: string;
    type: string;
}

export class Log {
    capsule = (title: string, info: string, type = 'primary') => {
        console.log(`%c ${title} %c ${info} %c`,
            `background:#35495E; padding: 1px; border-radius: 3px 0 0 3px;  color: #fff;`,
            `background:${typeColor(type)}; padding: 1px; border-radius: 0 3px 3px 0;  color: #fff;`,
            `background:transparent`
        );
    };

    colorful = (textArr: ColorFul[]) => {
        console.log(
            `%c${textArr.map((t) => t.text || '').join('%c')}`,
            ...textArr.map((t) => `color: ${typeColor(t.type)};`),
          );
    };

    default = (text: string) => {
        this.colorful([{ text, type: 'default' }]);
    };

    primary = (text: string) => {
        this.colorful([{ text, type: 'primary' }]);
    };

    success = (text: string) => {
        this.colorful([{ text, type: 'success' }]);
    };

    warning = (text: string) => {
        this.colorful([{ text, type: 'warning' }]);
    };

    danger = (text: string) => {
        this.colorful([{ text, type: 'danger' }]);
    };

    info = (text: string) => {
        this.colorful([{ text, type: 'info' }]);
    };
};

const log = new Log();

export default log;