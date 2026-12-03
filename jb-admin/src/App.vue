<script setup lang="ts">
import { useColorMode, useDark } from '@vueuse/core'

useColorMode({initialValue: 'dark'})

</script>

<template>
  <router-view></router-view>
</template>

<style scoped>
</style>

