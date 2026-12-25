import { Specification } from "@kanaries/graphic-walker/dist/interfaces";
import { IVegaSubset } from "../interfaces"

export function transNumber(num: any): number | null {
    if (isNaN(num)) {
        return null
    }
    return Number(num)
}

/**
 * 这是一个临时方案，因为我并不确定，自动化之后是直接使用vega spec还是自建spec，等确定之后，这里也需要改动。
 */
export function transVegaSubset2Schema (vegaSpec: IVegaSubset): Specification {
    const schema: Specification = {}
    if (typeof vegaSpec.mark === 'string') {
        schema.geomType = [vegaSpec.mark]
    } else {
        schema.geomType = [vegaSpec.mark.type]
    }
    schema.position = []
    if (vegaSpec.encoding.x) {
        vegaSpec.encoding.x.field && schema.position.push(vegaSpec.encoding.x.field)
    }
    if (vegaSpec.encoding.y) {
        vegaSpec.encoding.y.field && schema.position.push(vegaSpec.encoding.y.field)
    }
    schema.facets = []
    if (vegaSpec.encoding.row) {
        vegaSpec.encoding.row.field && schema.facets.push(vegaSpec.encoding.row.field)
    }
    if (vegaSpec.encoding.column) {
        vegaSpec.encoding.column.field && schema.facets.push(vegaSpec.encoding.column.field)
    }

    (['color', 'opacity', 'shape', 'size'] as const).forEach(channel => {
        if (vegaSpec.encoding[channel] && vegaSpec.encoding[channel]!.field) {
            schema[channel] = [vegaSpec.encoding[channel]!.field]
        }
    })
    const hasAgg = Boolean(Object.values(vegaSpec.encoding).find(encoding => {
        if (encoding && encoding.aggregate) {
            return true
        }
        return false
    }))
    schema.aggregate = hasAgg;
    return schema
}