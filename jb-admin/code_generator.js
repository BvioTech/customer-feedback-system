// eslint-disable-next-line no-undef
const args = process.argv.slice(2);

const acceptArgs = ['name', 'n', 'desc', 'd', 'filename', 'f', 'output', 'o', 'parent', 'p'];
const argMap = {
  name: 'modelName',
  n: 'modelName',
  desc: 'desc',
  d: 'desc',
  filename: 'filename',
  f: 'filename',
  output: 'output',
  o: 'output',
  parent: 'parent',
  p: 'parent',
};
const argObj = {};
args.forEach((arg) => {
  console.log(arg);
  const [key, value] = arg.split('=');
  if (acceptArgs.includes(key)) {
    argObj[argMap[key]] = value;
  }
});
const modelName = argObj.modelName || '';
const desc = argObj.desc || modelName;
const filename = argObj.filename || modelName;
const output = argObj.output || './src/views';
const parent = argObj.parent || '';

if (!modelName) {
  throw new Error('请输入模型名称');
}

const file_list = `<template>
<div class="view ${modelName}-list">
  <div class="card">
    <div class="card-title">{{ title }}</div>
    <fs-crud ref="crudRef" v-bind="crudBinding">
      <template #actionbar-left>
      </template>
    </fs-crud>
  </div>
</div>
</template>

<script setup lang="ts">
import { ref, onMounted } from "vue";
import { usePageStore } from "@/stores/page";
import { useFs } from "@fast-crud/fast-crud";
import createCrudOptions from "./crud";
import { useRouter } from "vue-router";

const router = useRouter();

const pageStore = usePageStore();

const props = defineProps({
});

const title = ref("${desc}");

const context: any = {
router,
};

const { crudRef, crudBinding, crudExpose } = useFs({ createCrudOptions, context });

// 你可以调用此方法，重新初始化crud配置
// resetCrudOptions(options);

onMounted(() => {
pageStore.setTitle({ title: title.value });
crudExpose.doRefresh();
});
</script>

<style scoped lang="less">
.${modelName}-list {
width: 100%;
height: 100%;

.card {
  height: 100%;
}
}
</style>
`;
const file_crud = `import { type CreateCrudOptionsProps, type CreateCrudOptionsRet, dict } from '@fast-crud/fast-crud'
import type { UserPageQuery } from '@fast-crud/fast-crud'
import { baseAdd, baseDel, baseEdit, basePage } from '@/plugin/request/index'
import { dictByType } from '@/dict'

const pageRequest = (query: UserPageQuery) => {
  return basePage('${modelName}', query)
}

const addRequest = ({ form }: any) => {
  return baseAdd('${modelName}', form)
}

const editRequest = ({ form }: any) => {
  return baseEdit('${modelName}', form)
}

const delRequest = ({ row }: any) => {
  return baseDel('${modelName}', row._id)
}

export default function ({ crudExpose, context }: CreateCrudOptionsProps): CreateCrudOptionsRet {
  return {
    crudOptions: {
      // 自定义crudOptions配置
      request: {
        pageRequest: (query: UserPageQuery) => {
          return pageRequest({...query, type: context.type})
        },
        addRequest,
        editRequest,
        delRequest
      },
      actionbar: {
        buttons: {
          add: { show: true }
        }
      },
      rowHandle: {
        buttons: {
          edit: { show: true },
          remove: { show: true },
          customView: {
            type: 'primary',
            size: 'small',
            show: false,
            text: '查看',
            click: ({ row }) => {
              context.router.push({ name: '${firstUpperCase(modelName)}View', params: { id: row._id } })
            }
          },

        }
      },
      columns: {
        id: {
          title: '编号',
          type: 'text',
          search: { show: true },
          width: 80,
          basic: true,
          readonly: true,
        },
        uuid: {
          title: 'UUID',
          type: 'text',
          search: { show: true },
          column: {
            align: 'center',
            resizable: true,
            width: 120,
            sortable: 'custom',
            order: 0,
          },
          readonly: true,
        },
        status: {
          title: '状态',
          type: 'dict-select',
          width: 80,
          basic: true,
          dict: dictByType('status')
        },
        createdAt: {
          column: {
            show: true
          }
        },
        updatedAt: {
          column: {
            show: true
          }
        },
        createdBy: {
          column: {
            show: true
          }
        },
        updatedBy: {
          column: {
            show: true
          }
        },
      }
    }
  }
}
`;
const file_detail = `<template>
<div class="${modelName}-detail"></div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import request from "@/plugin/request";
import { usePageStore } from "@/stores/page";
import dayjs from "dayjs";

const pageStore = usePageStore();

const props = defineProps({
  id: {
    type: String,
  },
});

const data = ref({});

const title = ref('${filename}详情');

async function getData() {
  const res: any = await request({ url: '/${`${modelName}`}/' + props.id, method: 'get' });
  data.value = res || {};
  title.value = res.id || '详情';
  pageStore.setTitle({ title: title.value });
}

onMounted(() => {
  getData();
});

</script>

<style lang="less" scoped>
.${modelName}-view {

}
</style>
`;

// eslint-disable-next-line no-undef
const fs = require('fs');

let dir = `${output}/${parent}`;
if (parent) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir);
  }
}
dir = `${dir}/${filename}`;
if (!fs.existsSync(dir)) {
  fs.mkdirSync(dir);
} else {
  throw new Error('文件夹已存在');
}
function firstUpperCase(str) {
  return str.replace(/^\S/, (s) => s.toUpperCase());
}
fs.writeFileSync(`${dir}/${firstUpperCase(modelName)}List.vue`, file_list);
fs.writeFileSync(`${dir}/crud.ts`, file_crud);
fs.writeFileSync(`${dir}/${firstUpperCase(modelName)}View.vue`, file_detail);
